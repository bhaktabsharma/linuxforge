export function Chip({ children, tone }: { children: React.ReactNode; tone?: string }) {
  return <span className={tone ? `chip chip-${tone}` : 'chip'}>{children}</span>;
}
