import type { Components } from "react-markdown";

export const MarkdownLink: NonNullable<Components["a"]> = ({
  children,
  href,
  title,
  id,
  "aria-describedby": describedBy,
  "aria-label": label,
}) => {
  if (!href) return <span>{children}</span>;
  const external = !href.startsWith("#");
  return (
    <a
      href={href}
      title={title}
      id={id}
      aria-describedby={describedBy}
      aria-label={label}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
    >
      {children}
    </a>
  );
};
