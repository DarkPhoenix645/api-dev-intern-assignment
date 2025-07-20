"use client";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Toaster, toast } from "sonner";
import { useEffect } from "react";
import { sendAnalyticsEvent, sendHeartbeat } from "@/lib/analytics";
import { getCookie } from "@/lib/utils";

export default function ExampleTwo() {
  useEffect(() => {
    sendAnalyticsEvent({ type: "pageview", page: "/example-two" });
    let heartbeatInterval: NodeJS.Timeout | undefined;
    if (getCookie("sessionId")) {
      heartbeatInterval = setInterval(() => {
        sendHeartbeat();
      }, 25 * 60 * 1000);
    }
    return () => {
      if (heartbeatInterval) clearInterval(heartbeatInterval);
    };
  }, []);
  const handleClick = async (msg: string, buttonText: string) => {
    await sendAnalyticsEvent({
      type: "click",
      page: "/example-two",
      metadata: { buttonText },
    });
    toast(msg);
  };
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-gradient-to-b from-[#090a1a] to-[#1e293b] text-foreground">
      <Card className="max-w-lg w-full mb-8">
        <CardHeader>
          <CardTitle>Example Page Two</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4">
            Lorem ipsum dolor sit amet, consectetur adipiscing elit.
            Pellentesque euismod, urna eu tincidunt consectetur, nisi nisl
            aliquam nunc, eget aliquam massa nisl quis neque. Mauris non tempor
            quam, et lacinia sapien.
          </p>
          <Button
            asChild
            className="mb-2 w-full"
            onClick={() =>
              handleClick(
                "Navigating to Example Page One",
                "Go to Example Page One"
              )
            }
          >
            <Link href="/example-one">Go to Example Page One</Link>
          </Button>
        </CardContent>
      </Card>
      <div className="flex flex-col gap-4 w-full max-w-lg">
        <Button
          variant="outline"
          onClick={() => handleClick("Random Action Clicked", "Random Action")}
        >
          Random Action
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            handleClick("Another Button Clicked", "Another Button")
          }
        >
          Another Button
        </Button>
      </div>
    </div>
  );
}
