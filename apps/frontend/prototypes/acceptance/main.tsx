import { Avatar } from "@/components/Avatar";
import { TypeIcon } from "@/components/TypeIcon";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Header, Shell, mount } from "../shell";

const items = [
  { type: "story", key: "WHS-12", title: "Scan a shelf label and enter the count", where: "Warehouse Stock Counting · Sprint 2", who: "Meas Piseth", points: 5 },
  { type: "bug", key: "WHS-21", title: "A count of zero is saved as empty", where: "Warehouse Stock Counting · Sprint 2", who: "Ouk Sreyneang", points: 2 },
] as const;

mount(
  <Shell active="Waiting for Acceptance">
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <Header title="Waiting for Acceptance" />
      <p className="text-muted-foreground">{items.length} items are waiting for your decision.</p>
      <div className="space-y-3">
        {items.map((item) => (
          <Card key={item.key} size="sm" className="flex-row flex-wrap items-center gap-4 px-4">
            <TypeIcon type={item.type} />
            <div className="min-w-48 flex-1 wrap-anywhere">
              <p>
                <span className="mr-2 text-muted-foreground">{item.key}</span>
                <span className="font-medium">{item.title}</span>
              </p>
              <p className="text-xs text-muted-foreground">{item.where}</p>
            </div>
            <span className="flex items-center gap-2">
              <Avatar name={item.who} />
              {item.who}
            </span>
            <span className="w-16 text-muted-foreground">{item.points} points</span>
            <Button>Review</Button>
          </Card>
        ))}
      </div>
    </div>
  </Shell>,
);
