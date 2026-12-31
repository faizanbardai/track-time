import type { ComponentProps } from 'react'

const Container = ({
  children,
  className = '',
  ...props
}: ComponentProps<'div'>) => (
  <div
    {...props}
    className={`${className} mx-auto w-full max-w-[1200px] px-2 py-2`}
  >
    {children}
  </div>
)

export default Container
