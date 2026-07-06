import { useCallback, useEffect, useRef, useState } from 'react'

export const GAMEPAD_BUTTONS = {
  A: 0,            // Cross (PS) / A (Xbox) — Handbrake
  B: 1,            // Circle (PS) / B (Xbox)
  X: 2,            // Square (PS) / X (Xbox)
  Y: 3,            // Triangle (PS) / Y (Xbox)
  LB: 4,           // L1 (PS) / LB (Xbox) — Shift Down
  RB: 5,           // R1 (PS) / RB (Xbox) — Shift Up
  LT: 6,           // L2 (PS) / LT (Xbox) — Brake / Reverse
  RT: 7,           // R2 (PS) / RT (Xbox) — Accelerate
  BACK: 8,         // Share/Select
  START: 9,        // Options/Start
  L3: 10,          // Left Stick Press
  R3: 11,          // Right Stick Press
  DPAD_UP: 12,
  DPAD_DOWN: 13,
  DPAD_LEFT: 14,
  DPAD_RIGHT: 15,
  HOME: 16,        // PS/Xbox button
} as const

export const GAMEPAD_AXES = {
  LEFT_STICK_X: 0,
  LEFT_STICK_Y: 1,
  RIGHT_STICK_X: 2,
  RIGHT_STICK_Y: 3,
} as const

export interface GamepadState {
  connected: boolean
  buttons: boolean[]
  buttonValues: number[]
  axes: number[]
}

// export interface GamepadDrivingInput {
//   steer: number
//   throttle: number
//   brake: number
//   handbrake: boolean
//   shiftUp: boolean
//   shiftDown: boolean
// }

export interface GamepadFightInput {
  moveX: number
  moveY: number
  leftPunch: boolean
  rightPunch: boolean
  leftKick: boolean
  rightKick: boolean
}



const EMPTY_STATE: GamepadState = {
  connected: false,
  buttons: [],
  buttonValues: [],
  axes: [],
}

interface UseGamepadOptions {
  deadzone?: number
  triggerDeadzone?: number
}

export function useFightGamepad(options?: UseGamepadOptions) {
  const deadzone = options?.deadzone ?? 0.15
  const triggerDeadzone = options?.triggerDeadzone ?? 0.05
  const [connected, setConnected] = useState(false)
  const gamepadIndexRef = useRef<number | null>(null)
  const stateRef = useRef<GamepadState>(EMPTY_STATE)
  const frameRef = useRef<number | null>(null)

  // Track previous button states for edge detection (press vs hold)
  const prevButtonsRef = useRef<boolean[]>([])

  useEffect(() => {
    const handleConnect = (e: GamepadEvent) => {
      console.log('[useFightGamepad] gamepadconnected event:', e.gamepad.id, 'index:', e.gamepad.index)
      gamepadIndexRef.current = e.gamepad.index
      setConnected(true)
    }

    const handleDisconnect = (e: GamepadEvent) => {
      if (gamepadIndexRef.current !== e.gamepad.index) return
      console.log('[useFightGamepad] gamepaddisconnected event:', e.gamepad.id)
      gamepadIndexRef.current = null
      stateRef.current = EMPTY_STATE
      prevButtonsRef.current = []
      setConnected(false)
    }

    window.addEventListener('gamepadconnected', handleConnect)
    window.addEventListener('gamepaddisconnected', handleDisconnect)

    const poll = () => {
      // Auto-discover: if we don't have a registered gamepad yet, scan every frame.
      // navigator.getGamepads() returns nulls until the browser is ready —
      // doing this in the poll loop (not just at mount) handles late detection.
      if (gamepadIndexRef.current === null) {
        for (const pad of navigator.getGamepads()) {
          if (pad) {
            console.log('[useFightGamepad] gamepad auto-discovered in poll:', pad.id, 'index:', pad.index)
            gamepadIndexRef.current = pad.index
            setConnected(true)
            break
          }
        }
      }

      const index = gamepadIndexRef.current
      if (index !== null) {
        const pad = navigator.getGamepads()[index]
        if (pad) {
          const buttons = pad.buttons.map((b) => b.pressed)
          const buttonValues = pad.buttons.map((b) => b.value)
          stateRef.current = {
            connected: true,
            buttons,
            buttonValues,
            axes: [...pad.axes],
          }
        } else {
          // Pad disappeared (e.g. USB glitch) — reset so we rescan next frame
          console.warn('[useFightGamepad] gamepad index', index, 'no longer available — rescanning')
          gamepadIndexRef.current = null
          stateRef.current = EMPTY_STATE
          setConnected(false)
        }
      }

      frameRef.current = requestAnimationFrame(poll)
    }

    console.log('[useFightGamepad] starting poll loop')
    frameRef.current = requestAnimationFrame(poll)

    return () => {
      window.removeEventListener('gamepadconnected', handleConnect)
      window.removeEventListener('gamepaddisconnected', handleDisconnect)
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    }
  }, [])

  // Apply deadzone to an axis value
  const applyDeadzone = useCallback((value: number, dz: number): number => {
    if (Math.abs(value) < dz) return 0
    // Remap so output starts at 0 right after deadzone
    const sign = Math.sign(value)
    return sign * ((Math.abs(value) - dz) / (1 - dz))
  }, [])

 

 const getFightInput = useCallback((): GamepadFightInput => {
    const { buttons, axes } = stateRef.current
    const prev = prevButtonsRef.current

    // movement: left stick X/Y axes
    const rawMoveX = axes[GAMEPAD_AXES.LEFT_STICK_X] ?? 0
    const rawMoveY = axes[GAMEPAD_AXES.LEFT_STICK_Y] ?? 0
    const moveX = applyDeadzone(rawMoveX, deadzone)
    const moveY = applyDeadzone(rawMoveY, deadzone)

    // D-pad movement fallback (digital, returns -1/0/1)
    let dpadMoveX = 0
    let dpadMoveY = 0
    if (buttons[GAMEPAD_BUTTONS.DPAD_LEFT]) dpadMoveX = -1
    else if (buttons[GAMEPAD_BUTTONS.DPAD_RIGHT]) dpadMoveX = 1
    if (buttons[GAMEPAD_BUTTONS.DPAD_UP]) dpadMoveY = -1
    else if (buttons[GAMEPAD_BUTTONS.DPAD_DOWN]) dpadMoveY = 1

    // Use analog stick if it has input, otherwise fall back to d-pad
    const finalMoveX = Math.abs(moveX) > 0 ? moveX : dpadMoveX
    const finalMoveY = Math.abs(moveY) > 0 ? moveY : dpadMoveY

    // Punch and Kick: edge-triggered (only on press, not hold)
    const leftPunchPressed = buttons[GAMEPAD_BUTTONS.X] ?? false
    const leftPunchWasPressed = prev[GAMEPAD_BUTTONS.X] ?? false
    const leftPunch = leftPunchPressed && !leftPunchWasPressed

    const rightPunchPressed = buttons[GAMEPAD_BUTTONS.Y] ?? false
    const rightPunchWasPressed = prev[GAMEPAD_BUTTONS.Y] ?? false
    const rightPunch = rightPunchPressed && !rightPunchWasPressed
    
    const leftKickPressed = buttons[GAMEPAD_BUTTONS.B] ?? false
    const leftKickWasPressed = prev[GAMEPAD_BUTTONS.B] ?? false
    const leftKick = leftKickPressed && !leftKickWasPressed

    const rightKickPressed = buttons[GAMEPAD_BUTTONS.A] ?? false
    const rightKickWasPressed = prev[GAMEPAD_BUTTONS.A] ?? false
    const rightKick = rightKickPressed && !rightKickWasPressed
    
    
    // Save current buttons as previous for next frame
    prevButtonsRef.current = [...buttons]

    return {
      moveX: finalMoveX,
      moveY: finalMoveY,
      leftPunch,
      rightPunch,
      leftKick,
      rightKick
    }
  },[
    deadzone, triggerDeadzone, applyDeadzone])




  const getRawState = useCallback(() => stateRef.current, [])

  return { connected, getRawState, getFightInput }
}
