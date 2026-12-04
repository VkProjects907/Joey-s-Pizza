import LoadingSpinner from "../ui/LoadingSpinner";

export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <LoadingSpinner message="Loading page…" />
    </div>
  );
}
