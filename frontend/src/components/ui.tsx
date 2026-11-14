import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

export function IconButton({
  label,
  icon,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string
  icon: IconName
}) {
  return (
    <button
      type="button"
      className={`icon-button ${className}`}
      aria-label={label}
      title={label}
      {...props}
    >
      <Icon name={icon} />
    </button>
  )
}

export function StateMessage({
  icon = 'info',
  title,
  children,
  variant = 'empty',
  headingLevel = 3,
}: {
  icon?: IconName
  title: string
  children: ReactNode
  variant?: 'empty' | 'loading' | 'error'
  headingLevel?: 2 | 3
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  return (
    <div
      className={`state-message state-${variant}`}
      role={
        variant === 'error'
          ? 'alert'
          : variant === 'loading'
            ? 'status'
            : undefined
      }
    >
      <span className="state-icon">
        <Icon name={variant === 'loading' ? 'refresh' : icon} />
      </span>
      <Heading>{title}</Heading>
      <p>{children}</p>
    </div>
  )
}
