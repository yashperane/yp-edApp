export function Skeleton({ className = "" }) {
  return <span aria-hidden="true" className={`skeleton ${className}`} />;
}

export function HintSkeleton() {
  return (
    <div className="skeleton-panel" aria-label="Loading logic steps">
      <Skeleton className="skeleton-title" />
      <div className="space-y-3">
        {[0, 1, 2, 3].map((item) => (
          <div className="skeleton-step" key={item}>
            <Skeleton className="skeleton-circle" />
            <div className="flex-1 space-y-2">
              <Skeleton className="skeleton-line skeleton-line-long" />
              <Skeleton className="skeleton-line skeleton-line-short" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReportSkeleton() {
  return (
    <div className="skeleton-panel" aria-label="Loading verification result">
      <Skeleton className="skeleton-title" />
      <div className="grid grid-cols-2 gap-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="space-y-2">
            <Skeleton className="skeleton-label" />
            <Skeleton className="skeleton-line skeleton-line-long" />
          </div>
        ))}
      </div>
      <Skeleton className="skeleton-block" />
    </div>
  );
}

export function VivaSkeleton() {
  return (
    <div className="card p-5 sm:p-6" aria-label="Loading viva questions">
      <Skeleton className="skeleton-title" />
      <div className="space-y-4">
        {[0, 1, 2, 3, 4].map((item) => (
          <div className="skeleton-question" key={item}>
            <Skeleton className="skeleton-line skeleton-line-long" />
            <div className="grid gap-2 sm:grid-cols-2">
              {[0, 1, 2, 3].map((option) => (
                <Skeleton className="skeleton-option" key={option} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
