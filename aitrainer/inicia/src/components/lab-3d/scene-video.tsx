/** Video de apoyo dentro de la escena (ejemplos de tareas y uso del headmount). */
export const VIDEO_TAREAS =
  "https://pub-71544807e7b74f1e9b0511c42bf56e31.r2.dev/entrena-la-ia-hoy/tasks.mp4";
export const VIDEO_HEADMOUNT =
  "https://pub-71544807e7b74f1e9b0511c42bf56e31.r2.dev/entrena-la-ia-hoy/usetheheadmount.mp4";

export default function SceneVideo({
  src,
  autoPlay,
  label,
}: {
  src: string;
  autoPlay: boolean;
  label: string;
}) {
  return (
    <video
      className="h-full w-full object-cover"
      src={src}
      muted
      loop
      playsInline
      autoPlay={autoPlay}
      controls={!autoPlay}
      preload="metadata"
      aria-label={label}
    />
  );
}
