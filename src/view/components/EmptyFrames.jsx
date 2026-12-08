/**
 * Three empty frames where pictograms will go. The picture is for the child,
 * the sentence beside it for the adult.
 */
export default function EmptyFrames() {
  return (
    <span className="empty-frames" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}
