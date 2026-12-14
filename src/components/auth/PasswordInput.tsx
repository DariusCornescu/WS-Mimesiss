'use client'

import { useState, type InputHTMLAttributes } from 'react'
import { FiEye, FiEyeOff } from 'react-icons/fi'
import styles from './auth.module.css'

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> & {
  id: string
  autoComplete: 'current-password' | 'new-password'
}

/** Password control with a show/hide toggle that keeps a 44px target. */
export default function PasswordInput(props: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  return (
    <div className={styles.passwordWrap}>
      <input {...props} type={visible ? 'text' : 'password'} className="field pr-12" />
      <button
        type="button"
        className={styles.eye}
        aria-label={visible ? 'Ascunde parola' : 'Arată parola'}
        aria-pressed={visible}
        aria-controls={props.id}
        onClick={() => setVisible(value => !value)}
      >
        {visible ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
      </button>
    </div>
  )
}
