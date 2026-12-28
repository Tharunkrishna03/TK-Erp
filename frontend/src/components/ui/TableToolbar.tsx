"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  className,
}: SearchInputProps) {
  return (
    <div className={cn("relative w-full sm:max-w-xs", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A0A19D]" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-h-[40px] w-full rounded-[14px] border border-[#E3E5E4] bg-white pl-9 pr-8 text-xs text-[#29291F] placeholder:text-[#A0A19D] transition-all focus:border-[#FA4548] focus:outline-none focus:ring-2 focus:ring-[#FA4548]/15 dark:border-[#323734] dark:bg-[#1f2220] dark:text-[#f1f3f2]"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[#A0A19D] hover:bg-[#EDEDEA] hover:text-[#29291F] dark:hover:bg-[#282c2a] dark:hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export interface PaginationBarProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  className?: string;
}

export function PaginationBar({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50],
  className,
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 border-t border-[#E3E5E4] bg-white px-4 py-3 text-xs text-[#777873] sm:flex-row sm:items-center sm:justify-between dark:border-[#323734] dark:bg-[#1f2220] dark:text-[#b0b3ae]",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Showing <strong className="text-[#29291F] dark:text-white">{start}–{end}</strong> of{" "}
          <strong className="text-[#29291F] dark:text-white">{totalItems}</strong>
        </span>
        {onPageSizeChange && (
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="Rows per page"
            className="rounded-[10px] border border-[#E3E5E4] bg-[#EDEDEA]/60 px-2 py-1 text-xs font-medium text-[#29291F] focus:border-[#FA4548] focus:outline-none dark:border-[#323734] dark:bg-[#161817] dark:text-[#f1f3f2]"
          >
            {pageSizeOptions.map((sz) => (
              <option key={sz} value={sz}>
                {sz} / page
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Previous page"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E3E5E4] bg-white text-[#29291F] hover:bg-[#EDEDEA] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#323734] dark:bg-[#161817] dark:text-[#f1f3f2] dark:hover:bg-[#282c2a]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="min-w-[68px] text-center font-semibold text-[#29291F] dark:text-white">
          {safePage} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label="Next page"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E3E5E4] bg-white text-[#29291F] hover:bg-[#EDEDEA] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#323734] dark:bg-[#161817] dark:text-[#f1f3f2] dark:hover:bg-[#282c2a]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function usePaginatedList<T>(items: T[], defaultPageSize = 10) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginatedItems = useMemo(() => {
    const start = (Math.min(page, totalPages) - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, page, pageSize, totalPages]);

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setPage(1);
  };

  return {
    page: Math.min(page, totalPages),
    pageSize,
    totalItems: items.length,
    totalPages,
    paginatedItems,
    setPage,
    setPageSize: handlePageSizeChange,
  };
}
