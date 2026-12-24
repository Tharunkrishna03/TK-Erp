export default function GlobalLoading() {
  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-[#E5EBED] dark:bg-[#161817]">
      <div className="flex flex-col items-center gap-4">
        <div className="relative flex h-20 w-20 items-center justify-center">
          <div className="absolute inset-0 rounded-[22px] border-[3px] border-[#E3E5E4] border-t-[#FA4548] animate-spin dark:border-[#323734] dark:border-t-[#FA4548]" />
          <img
            src="/logo.png"
            alt="TK Infotechsoft"
            className="h-11 w-11 rounded-[12px] bg-white object-contain p-1 shadow-sm"
          />
        </div>
        <div className="text-center">
          <p className="text-sm font-bold tracking-tight text-[#29291F] dark:text-[#f1f3f2]">
            TK Infotechsoft
          </p>
          <p className="mt-0.5 text-xs font-medium text-[#777873] dark:text-[#b0b3ae]">
            Loading workspace...
          </p>
        </div>
      </div>
    </div>
  );
}
