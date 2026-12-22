"use client";

import { useState, type ReactNode } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { LeadFiles } from "./lead-files";

export function InquiryTabs({ id, children }: { id: string; children: ReactNode }) {
  const [view, setView] = useState("inquiry");
  return (
    <Tabs.Root value={view} onValueChange={setView}>
      <Tabs.List
        className="mb-4 inline-flex rounded-xl bg-muted p-1 text-sm font-semibold"
        aria-label="Website inquiry"
      >
        {["Inquiry", "Files"].map((title) => (
          <Tabs.Trigger
            key={title}
            value={title.toLowerCase()}
            className="min-h-10 rounded-lg px-5 text-muted-foreground hover:text-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm"
          >
            {title}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      <Tabs.Content value="inquiry" forceMount hidden={view !== "inquiry"} className="space-y-4">
        {children}
      </Tabs.Content>
      <Tabs.Content value="files" forceMount hidden={view !== "files"}>
        <LeadFiles lead={"inquiry:" + id} active={view === "files"} />
      </Tabs.Content>
    </Tabs.Root>
  );
}
