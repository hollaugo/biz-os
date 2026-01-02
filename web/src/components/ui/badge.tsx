import * as React from "react";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "lead" | "vendor" | "support" | "urgent" | "high" | "medium" | "low";
}

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className = "", variant = "default", ...props }, ref) => {
    const baseStyles =
      "inline-flex items-center text-xs uppercase tracking-[0.12em] px-2 py-1 rounded-full border font-medium";

    const variants = {
      default: "border-[var(--border)] text-[var(--muted)] bg-transparent",
      // Category badges
      lead: "border-emerald-500/30 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 dark:text-emerald-400",
      vendor: "border-blue-500/30 text-blue-600 bg-blue-50 dark:bg-blue-950/30 dark:text-blue-400",
      support: "border-purple-500/30 text-purple-600 bg-purple-50 dark:bg-purple-950/30 dark:text-purple-400",
      // Priority badges
      urgent: "border-red-500/30 text-red-600 bg-red-50 dark:bg-red-950/30 dark:text-red-400",
      high: "border-orange-500/30 text-orange-600 bg-orange-50 dark:bg-orange-950/30 dark:text-orange-400",
      medium: "border-yellow-500/30 text-yellow-600 bg-yellow-50 dark:bg-yellow-950/30 dark:text-yellow-400",
      low: "border-gray-500/30 text-gray-600 bg-gray-50 dark:bg-gray-800/30 dark:text-gray-400",
    };

    const combinedClassName = `${baseStyles} ${variants[variant]} ${className}`;

    return <span className={combinedClassName} ref={ref} {...props} />;
  }
);

Badge.displayName = "Badge";

export { Badge };
