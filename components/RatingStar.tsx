export function RatingStar({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={`rating-star${className ? ` ${className}` : ""}`}
    >
      <path d="M12 2.4l2.95 5.98 6.6.96-4.78 4.66 1.13 6.57L12 17.47 6.1 20.57l1.13-6.57L2.45 9.34l6.6-.96L12 2.4Z" />
    </svg>
  );
}
