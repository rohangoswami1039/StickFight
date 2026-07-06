import { useEffect, useRef, useState } from "react";
import { useFightGamepad, type GamepadFightInput } from "./hooks/useFightgamepad";

const App = () => {
  const { connected, getFightInput, getRawState } = useFightGamepad({
    deadzone: 0.15,
    triggerDeadzone: 0.05,
  });

  // --- Keyboard input tracking ---
  const [pressedKeys, setPressedKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      setPressedKeys((prev) => {
        if (prev.has(e.code)) return prev; // suppress key-repeat
        const next = new Set(prev);
        next.add(e.code);
        console.log(`[Keyboard] ▼ DOWN  code="${e.code}"  key="${e.key}"`);
        return next;
      });
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      setPressedKeys((prev) => {
        if (!prev.has(e.code)) return prev;
        const next = new Set(prev);
        next.delete(e.code);
        console.log(`[Keyboard] ▲ UP    code="${e.code}"  key="${e.key}"`);
        return next;
      });
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  // --- Gamepad connection logging ---
  useEffect(() => {
    const handleGamepadConnected = (event: GamepadEvent) => {
      console.log(
        `[Gamepad] ✔ CONNECTED   id="${event.gamepad.id}"  index=${event.gamepad.index}`
      );
    };
    const handleGamepadDisconnected = (event: GamepadEvent) => {
      console.log(
        `[Gamepad] ✘ DISCONNECTED id="${event.gamepad.id}"  index=${event.gamepad.index}`
      );
    };
    window.addEventListener("gamepadconnected", handleGamepadConnected);
    window.addEventListener("gamepaddisconnected", handleGamepadDisconnected);
    return () => {
      window.removeEventListener("gamepadconnected", handleGamepadConnected);
      window.removeEventListener("gamepaddisconnected", handleGamepadDisconnected);
    };
  }, []);

  // --- Keep latest getFightInput / getRawState in refs so the rAF loop
  //     never needs to restart when they change reference between renders ---
  const getFightInputRef = useRef(getFightInput);
  const getRawStateRef = useRef(getRawState);
  getFightInputRef.current = getFightInput;
  getRawStateRef.current = getRawState;

  // --- Gamepad fight input polling & logging via rAF (stable – runs once) ---
  const prevInputRef = useRef<GamepadFightInput>({
    moveX: 0, moveY: 0,
    leftPunch: false, rightPunch: false,
    leftKick: false, rightKick: false,
  });
  const frameCountRef = useRef(0);
  const fightInputRef = useRef<GamepadFightInput>(prevInputRef.current);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const loop = () => {
      frameCountRef.current++;
      const frame = frameCountRef.current;

      // ── DIAGNOSTIC: first 5 frames – raw gamepad API & hook state ──
      if (frame <= 5) {
        const pads = navigator.getGamepads();
        const connectedPads = Array.from(pads).filter(Boolean);
        console.log(
          `[Debug] frame=${frame}  navigator.getGamepads() connected count=${connectedPads.length}`,
          connectedPads.map((p) => ({ id: p!.id, index: p!.index,
            buttons: p!.buttons.map((b, i) => (b.pressed ? i : null)).filter((v) => v !== null),
            axes: p!.axes.map((a) => +a.toFixed(3))
          }))
        );
        const raw = getRawStateRef.current();
        console.log(`[Debug] frame=${frame}  hook stateRef =`, raw);
      }

      // ── DIAGNOSTIC: every 180 frames (~3 s) afterwards ──
      if (frame > 5 && frame % 180 === 0) {
        const raw = getRawStateRef.current();
        const pressedIdxs = raw.buttons
          .map((b, i) => (b ? i : null))
          .filter((v) => v !== null);
        console.log(
          `[Gamepad] ♻ RAW frame=${frame}`,
          `pressed=[${pressedIdxs}]`,
          `axes=[${raw.axes.map((a) => a.toFixed(3)).join(", ")}]`
        );
      }

      const input = getFightInputRef.current();
      const prev = prevInputRef.current;

      // ── Movement ──
      const moveXChanged = Math.abs(input.moveX - prev.moveX) > 0.01;
      const moveYChanged = Math.abs(input.moveY - prev.moveY) > 0.01;
      if (moveXChanged || moveYChanged) {
        if (input.moveX !== 0 || input.moveY !== 0) {
          console.log(
            `[Gamepad] ↕ MOVE  moveX=${input.moveX.toFixed(3)}  moveY=${input.moveY.toFixed(3)}`
          );
        } else {
          console.log(`[Gamepad] ⦿ MOVE  stick returned to center`);
        }
      }

      // ── Actions: getFightInput is already edge-triggered (true for 1 frame) ──
      if (input.leftPunch)  console.log("[Gamepad] 👊 leftPunch");
      if (input.rightPunch) console.log("[Gamepad] 👊 rightPunch");
      if (input.leftKick)   console.log("[Gamepad] 🦵 leftKick");
      if (input.rightKick)  console.log("[Gamepad] 🦵 rightKick");

      prevInputRef.current = input;
      fightInputRef.current = input;
      rafRef.current = requestAnimationFrame(loop);
    };

    console.log("[App] ▶ rAF poll loop STARTED");
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        console.log("[App] ■ rAF poll loop STOPPED");
      }
    };
  }, []); // ← empty deps: loop runs once and never restarts

  return (
    <>
      <div>
        <p>Gamepad connected: {connected ? "Yes" : "No"}</p>
        <p>Active keys: {[...pressedKeys].join(", ") || "none"}</p>
        <p>Fight input: {JSON.stringify(fightInputRef.current)}</p>
      </div>
    </>
  );
};

export default App;
