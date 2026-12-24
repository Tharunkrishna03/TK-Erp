export default function ErpLoading() {
  return (
    <div className="flex min-h-[60dvh] w-full items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <div className="absolute inset-0 rounded-[18px] border-[3px] border-[#E3E5E4] border-t-[#FA4548] animate-spin dark:border-[#323734] dark:border-t-[#FA4548]" />
          <img
            src="/logo.png"
            alt="Loading"
            className="h-9 w-9 rounded-[10px] bg-white object-contain p-1 shadow-xs"
          />
        </div>
        <p className="text-xs font-semibold text-[#777873] dark:text-[#b0b3ae]">
          Loading page...
        </p>
      </div>
    </div>
  );
}
