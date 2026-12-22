import type { ComponentProps } from "react";
import { formatDistanceToNow } from "date-fns";

import { Badge } from "@/components/ui/badge";

import type { MailItem } from "@/lib/mail-organize";
import { cn } from "@/lib/utils";
import { brandForProject, brandLabel } from "@/lib/mail-brands";

interface MailListProps {
  items: MailItem[];
  selected?: string;
  onSelect: (id: string) => void;
}

export function MailList({ items, selected, onSelect }: MailListProps) {
  if (!items.length) {
    return (
      <p className="p-8 text-center text-sm text-muted-foreground">
        No matching messages in the loaded mail.
      </p>
    );
  }

  return (
    <div className="h-full overflow-y-auto overflow-x-hidden">
      <div className="flex flex-col gap-2 p-4 pt-0">
        {items.map((item) => (
          <button
            key={item.id}
            className={cn(
              "flex flex-col items-start gap-2 min-w-0 [overflow-wrap:anywhere] rounded-lg border p-3 text-left text-sm transition-all hover:bg-accent",
              selected === item.id && "bg-muted",
            )}
            onClick={() => onSelect(item.id)}
          >
            <div className="flex w-full flex-col gap-1">
              <div className="flex items-center">
                <div className="flex items-center gap-2">
                  <div className="font-semibold">
                    {item.direction === "sent" ? `To ${item.to[0] ?? ""}` : item.fromName}
                  </div>
                  {!item.handled && item.direction === "received" && item.priority !== "low" && (
                    <span
                      className={cn(
                        "flex h-2 w-2 rounded-full",
                        item.priority === "urgent" ? "bg-bad" : "bg-primary",
                      )}
                    />
                  )}
                </div>
                <div
                  className={cn(
                    "ml-auto shrink-0 pl-2 text-xs",
                    selected === item.id ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {formatDistanceToNow(new Date(item.date), { addSuffix: true })}
                </div>
              </div>
              <div className="line-clamp-2 text-xs font-medium">{item.subject}</div>
              <div className="truncate text-xs text-muted-foreground">
                {item.direction === "sent" ? item.from : (item.recipients ?? item.to).join(", ")}
              </div>
            </div>
            {item.summary && (
              <div className="line-clamp-2 text-xs text-muted-foreground">{item.summary}</div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={badgeVariant(item.category)}>{item.category}</Badge>
              {item.project && (
                <Badge variant="outline">
                  {item.project === "kynomy"
                    ? "Axtevi · Kynomy"
                    : (brandLabel(brandForProject(item.project)) ?? item.project)}
                </Badge>
              )}
              {item.forwarded && <Badge variant="outline">Forwarded</Badge>}
              {item.deliveryStatus && <Badge variant="secondary">{item.deliveryStatus}</Badge>}
              {item.handled && <Badge variant="outline">handled</Badge>}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function badgeVariant(category: string): ComponentProps<typeof Badge>["variant"] {
  if (category === "Alerts") return "destructive";
  if (category === "Customers") return "default";
  return "secondary";
}
