import type { TherapistDiscoveryPagination } from '@/types/therapist-discovery';

type DiscoveryPaginationProps = {
  pagination: TherapistDiscoveryPagination;
  onPageChange: (page: number) => void;
};

export function DiscoveryPagination({
  pagination,
  onPageChange,
}: DiscoveryPaginationProps) {
  if (pagination.totalPages <= 1) {
    return null;
  }

  const pages = Array.from({ length: pagination.totalPages }, (_, index) => index + 1).filter(
    (page) => {
      if (pagination.totalPages <= 7) return true;
      if (page === 1 || page === pagination.totalPages) return true;
      return Math.abs(page - pagination.page) <= 1;
    },
  );

  return (
    <nav
      aria-label="Therapist discovery pagination"
      className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-4 shadow-sm sm:flex-row"
    >
      <button
        type="button"
        disabled={!pagination.hasPreviousPage}
        onClick={() => onPageChange(pagination.page - 1)}
        className="w-full rounded-xl border border-[#D8C8B8] px-4 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
      >
        Previous
      </button>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {pages.map((page, index) => {
          const previous = pages[index - 1];
          const showGap = previous && page - previous > 1;

          return (
            <span key={page} className="flex items-center gap-2">
              {showGap && <span className="text-sm text-[#8A7C70]">...</span>}
              <button
                type="button"
                onClick={() => onPageChange(page)}
                className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
                  page === pagination.page
                    ? 'bg-[#8B6B55] text-[#FFF8F1]'
                    : 'border border-[#D8C8B8] text-[#6B5F53] hover:bg-[#F7EFE7]'
                }`}
                aria-current={page === pagination.page ? 'page' : undefined}
              >
                {page}
              </button>
            </span>
          );
        })}
      </div>

      <button
        type="button"
        disabled={!pagination.hasNextPage}
        onClick={() => onPageChange(pagination.page + 1)}
        className="w-full rounded-xl border border-[#D8C8B8] px-4 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
      >
        Next
      </button>
    </nav>
  );
}
