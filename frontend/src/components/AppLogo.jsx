import { Link } from "react-router-dom";

const SIZES = {
  sm: { img: "h-9 w-9", title: "text-sm", tag: "text-[8px]" },
  md: { img: "h-11 w-11", title: "text-sm", tag: "text-[9px]" },
  lg: { img: "h-14 w-14", title: "text-lg", tag: "text-[10px]" },
};

export default function AppLogo({
  to = "/",
  size = "md",
  showText = true,
  className = "",
}) {
  const s = SIZES[size] || SIZES.md;

  const content = (
    <>
      <img
        src="/favicon.svg"
        alt="ZEROFAKE"
        className={`${s.img} shrink-0 rounded-xl shadow-[0_0_18px_rgba(0,240,255,0.2)]`}
      />
      {showText && (
        <div className="min-w-0">
          <span className={`font-display font-bold tracking-wider text-white ${s.title}`}>
            ZEROFAKE
          </span>
          <p className={`uppercase tracking-widest text-white/40 ${s.tag}`}>
            Zero Tolerance
          </p>
        </div>
      )}
    </>
  );

  const baseClass = `flex items-center gap-3 ${className}`;

  if (to == null || to === "") {
    return <div className={baseClass}>{content}</div>;
  }

  return (
    <Link to={to} className={`${baseClass} transition opacity-90 hover:opacity-100`}>
      {content}
    </Link>
  );
}
