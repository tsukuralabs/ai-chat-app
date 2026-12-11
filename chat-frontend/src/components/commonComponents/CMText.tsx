import type { ComponentPropsWithoutRef, ElementType, ReactNode } from 'react'
import './CMText.css'

export type CMTextVariant =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'subtitle'
  | 'body'
  | 'caption'
  | 'label'

export type CMTextColor =
  | 'default'
  | 'secondary'
  | 'primary'
  | 'success'
  | 'danger'
  | 'warning'
  | 'inverse'

export type CMTextWeight = 'regular' | 'medium' | 'semibold' | 'bold'
export type CMTextAlign = 'left' | 'center' | 'right'

type CMTextOwnProps<T extends ElementType = 'p'> = {
  as?: T
  variant?: CMTextVariant
  color?: CMTextColor
  weight?: CMTextWeight
  align?: CMTextAlign
  truncate?: boolean
  className?: string
  children?: ReactNode
}

export type CMTextProps<T extends ElementType = 'p'> = CMTextOwnProps<T> &
  Omit<ComponentPropsWithoutRef<T>, keyof CMTextOwnProps<T>>

const VARIANT_TAG_MAP: Record<CMTextVariant, ElementType> = {
  h1: 'h1',
  h2: 'h2',
  h3: 'h3',
  subtitle: 'p',
  body: 'p',
  caption: 'span',
  label: 'span',
}

/**
 * Shared typography component aligned with the ChatMate theme tokens.
 */
export function CMText<T extends ElementType = 'p'>({
  as,
  variant = 'body',
  color,
  weight,
  align,
  truncate = false,
  className = '',
  children,
  ...restProps
}: CMTextProps<T>) {
  const Component = as ?? VARIANT_TAG_MAP[variant]

  const classes = [
    'cm-text',
    `cm-text--${variant}`,
    color ? `cm-text--color-${color}` : '',
    weight ? `cm-text--weight-${weight}` : '',
    align ? `cm-text--align-${align}` : '',
    truncate ? 'cm-text--truncate' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <Component className={classes} {...restProps}>
      {children}
    </Component>
  )
}
