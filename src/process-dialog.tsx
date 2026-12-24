import { ChevronRight, Square } from "lucide-react";
import { Info, Modal, Time, Web, rowUrl } from "./components/common";
import { Button } from "./components/ui/button";
import { Kind, register, stop } from "./listener-actions";
import { call, go, run, set, useDeck } from "./store";
export function ProcessDialog({ identity }: { identity: string }) {
  const { projects, listeners } = useDeck((s) => s.data!);
  const row = listeners.find((r) => r.key === identity),
    close = () => set({ selected: undefined });
  return (
    <Modal title="Process details" close={close}>
      {!row ? (
        <p>This process is no longer listening.</p>
      ) : (
        <>
          <Info label="Process">
            {row.name} · PID {row.pid}
          </Info>
          <Info label="Source">
            <Kind row={row} />
          </Info>
          <Info label="TCP listener">
            <code>
              {row.address}:{row.port}
            </code>
          </Info>
          <Info label="Directory">
            <code>{row.cwd || "Unavailable"}</code>
          </Info>
          <Info label="Uptime">
            <Time since={row.since} />
          </Info>
          {row.projectId && (
            <Info label="Project">
              <Button
                variant="ghost"
                onClick={() => go("Projects", row.projectId)}
              >
                {projects.find((p) => p.id === row.projectId)?.name}
                <ChevronRight />
              </Button>
            </Info>
          )}
          {row.kind === "Service" ? (
            <p className="mt-4">
              Protected listener. LocalDeck cannot stop it.
            </p>
          ) : (
            <>
              {row.kind === "External" && (
                <>
                  <p className="my-3">
                    Started outside LocalDeck. Terminal output is unavailable.
                  </p>
                  {!!projects.length && (
                    <select
                      aria-label="Associate project"
                      className="w-full mb-3"
                      value={row.projectId || ""}
                      onChange={(e) =>
                        run(
                          () =>
                            call("associate", {
                              id: e.target.value,
                              key: identity,
                            }),
                          "Associated for this process lifetime",
                        )
                      }
                    >
                      <option disabled value="">
                        Associate with a project…
                      </option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}
              <div className="row mt-4">
                <Web
                  identity={identity}
                  url={rowUrl(
                    row,
                    projects.find((p) => p.id === row.projectId),
                  )}
                />
                {!row.projectId && (
                  <Button variant="outline" onClick={() => register(row)}>
                    Register as project
                  </Button>
                )}
                <Button variant="destructive" onClick={() => stop(row)}>
                  <Square />
                  Stop process
                </Button>
              </div>
            </>
          )}
        </>
      )}
    </Modal>
  );
}
