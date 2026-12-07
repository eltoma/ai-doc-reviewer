declare module '@plantuml/core' {
  export function renderToString(
    lines: string[],
    onSuccess: (svg: string) => void,
    onError: (error: unknown) => void,
    options?: unknown,
  ): void

  export function render(
    lines: string[],
    elementId: string,
    options?: unknown,
  ): void
}
