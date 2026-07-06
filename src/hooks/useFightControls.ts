import { useCallback, useEffect, useRef } from "react"
import { useFightGamepad } from "./useFightgamepad"

export interface FightControls {
    leftPunch:boolean
    rightPunch:boolean
    leftKick:boolean
    rightKick:boolean
}

export const useFightControls = () => {
    // Track key states
    const keysRef = useRef<Set<string>>(new Set())
    const { getFightInput: getGamepadInput } = useFightGamepad()

    
    // Track key edge detection for punch and kick keys
    const prevLeftPunchRef = useRef(false)
    const prevRightPunchRef = useRef(false)
    const prevLeftKickRef = useRef(false)
    const prevRightKickRef = useRef(false)
    
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            keysRef.current.add(e.code)
            if (e.code === 'Space') e.preventDefault()
        }
        const handleKeyUp = (e: KeyboardEvent) => {
            keysRef.current.delete(e.code)
        }
        window.addEventListener('keydown', handleKeyDown)
        window.addEventListener('keyup', handleKeyUp)
        return () => {
            window.removeEventListener('keydown', handleKeyDown)
            window.removeEventListener('keyup', handleKeyUp)
        }
    },[])

    const getControls = useCallback((): FightControls => {
        const keys = keysRef.current
        const gamepad = getGamepadInput()

        // --- Movement inputs ---
        // Movement: keyboard WASD: left stick X/Y axes
        const kbMoveX = keys.has('RightArrow') ? 1 : 0
        const kbMoveY = keys.has('DownArrow') ? 1 : 0

        // Movement: left stick X/Y axes
        const moveX = gamepad.moveX
        const moveY = gamepad.moveY



        // --- Keyboard inputs ---
        // Keyboard punch and kick: edge-triggered
        const kbLeftPunch = keys.has('KeyA')
        const kbRightPunch = keys.has('KeyS')
        const kbLeftKick = keys.has('KeyZ')
        const kbRightKick = keys.has('KeyX')


        // --- Gamepad inputs ---
        // Gamepad punch and kick: edge-triggered
        const gpLeftPunch = gamepad.leftPunch
        const gpRightPunch = gamepad.rightPunch
        const gpLeftKick = gamepad.leftKick
        const gpRightKick = gamepad.rightKick

        // Combine keyboard and gamepad inputs
        const leftPunch = kbLeftPunch || gpLeftPunch
        const rightPunch = kbRightPunch || gpRightPunch
        const leftKick = kbLeftKick || gpLeftKick
        const rightKick = kbRightKick || gpRightKick
        
        return {
            leftPunch,
            rightPunch,
            leftKick,
            rightKick
        }

    },[getGamepadInput])

    return { getControls }



}