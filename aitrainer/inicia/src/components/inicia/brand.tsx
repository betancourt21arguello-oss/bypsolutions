const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function Logo({ className = "h-10" }: { className?: string }) {
  return (
    <img
      src={`${basePath}/brand/logo.png`}
      alt="ByP Solutions"
      width={160}
      height={40}
      className={`${className} w-auto object-contain`}
    />
  );
}

export function Background() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      <div className="absolute inset-0 bg-[#F5F9FE]" />
      <div className="absolute -top-40 left-1/2 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-sky-200/40 blur-[120px]" />
      <div className="absolute top-1/3 -left-40 h-[400px] w-[400px] rounded-full bg-blue-200/40 blur-[100px]" />
      <div className="absolute bottom-0 -right-40 h-[400px] w-[400px] rounded-full bg-indigo-200/30 blur-[100px]" />
    </div>
  );
}
