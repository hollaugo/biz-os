"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface AgentTriggerProps {
  onRun: () => Promise<{
    tasks_created: number;
    by_category: { lead: number; vendor: number; support: number };
    errors?: string[];
  }>;
}

export function AgentTrigger({ onRun }: AgentTriggerProps) {
  const [isRunning, setIsRunning] = useState(false);
  const [lastResult, setLastResult] = useState<{
    tasks_created: number;
    by_category: { lead: number; vendor: number; support: number };
    timestamp: Date;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async () => {
    setIsRunning(true);
    setError(null);

    try {
      const result = await onRun();
      setLastResult({
        tasks_created: result.tasks_created,
        by_category: result.by_category,
        timestamp: new Date(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run agent");
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <h3 className="font-semibold text-base">Email Concierge</h3>
            <p className="text-sm text-[var(--muted)] mt-1">
              Scans your inbox, classifies emails, and generates reply suggestions
            </p>

            {lastResult && (
              <p className="text-xs text-[var(--muted)] mt-2">
                Last run: {lastResult.timestamp.toLocaleTimeString()} &middot;{" "}
                {lastResult.tasks_created} tasks created
                {lastResult.tasks_created > 0 && (
                  <span className="ml-1">
                    ({lastResult.by_category.lead} leads,{" "}
                    {lastResult.by_category.vendor} vendor,{" "}
                    {lastResult.by_category.support} support)
                  </span>
                )}
              </p>
            )}

            {error && (
              <p className="text-xs text-red-500 mt-2">{error}</p>
            )}
          </div>

          <Button
            onClick={handleRun}
            disabled={isRunning}
            size="sm"
            className="ml-4"
          >
            {isRunning ? (
              <>
                <span className="animate-spin mr-2">&#8635;</span>
                Running...
              </>
            ) : (
              "Run Now"
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
