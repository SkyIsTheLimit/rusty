import type { ReactNode } from "react";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { FolderOpen } from "lucide-react";
import rustyDark from "../../../../../../assets/rusty-logo-dark.svg?no-inline";
import rustyLight from "../../../../../../assets/rusty-logo-light.svg?no-inline";

export function WorkspaceEmpty({
  theme,
  title,
  description,
  children,
}: {
  theme: "light" | "dark";
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <Empty>
      <EmptyHeader className="w-full max-w-md items-start text-left">
        <img
          src={theme === "dark" ? rustyDark : rustyLight}
          width={160}
          height={55}
          alt="Rusty"
          className="mb-4 h-auto w-40 max-w-full"
        />
        <div className="flex items-start gap-3 text-left">
          <EmptyMedia variant="icon" className="relative top-2">
            <FolderOpen aria-hidden="true" />
          </EmptyMedia>
          <div className="grid gap-1">
            <EmptyTitle role="heading" aria-level={1} className="text-base">
              {title}
            </EmptyTitle>
            <EmptyDescription className="text-sm w-full">
              {description}
            </EmptyDescription>
          </div>
        </div>
      </EmptyHeader>
      <EmptyContent className="w-full max-w-md items-start text-left">
        {children}
      </EmptyContent>
    </Empty>
  );
}
