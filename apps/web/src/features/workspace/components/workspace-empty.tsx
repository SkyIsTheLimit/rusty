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
import { RustyWordmark } from "./rusty-wordmark";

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
        <RustyWordmark theme={theme} />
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
