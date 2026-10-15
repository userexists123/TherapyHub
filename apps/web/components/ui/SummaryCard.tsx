type SummaryCardProps = {
  title: string;
  value: string;
  helper: string;
};

export function SummaryCard({
  title,
  value,
  helper,
}: SummaryCardProps) {
  return (
    <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
      <p className="text-sm text-[#7B6F63]">{title}</p>

      <p className="mt-2 text-3xl font-semibold text-[#4A4036]">
        {value}
      </p>

      <p className="mt-2 text-sm text-[#8A7C70]">
        {helper}
      </p>
    </section>
  );
}