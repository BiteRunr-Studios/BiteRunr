type Frame = { width: number; height: number };
type Insets = { top: number; right: number; bottom: number; left: number };

// Keep the gutter over the middle of the window, even when the status bar
// takes up more space on one side. Never infer the device from its size.
export function deliLayout(frame: Frame, insets: Insets, fontScale: number) {
  const width = Math.max(0, frame.width - insets.left - insets.right);
  const height = Math.max(0, frame.height - insets.top - insets.bottom);
  const gap = 48;
  const left = (frame.width - gap) / 2 - insets.left;
  const right = (frame.width - gap) / 2 - insets.right;
  const wide = Math.min(left, right) >= 340 && fontScale <= 1.35;
  return { width, height, wide, left, right, gap, fontScale };
}
