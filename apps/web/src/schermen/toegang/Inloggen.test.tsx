import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastBron } from "../../componenten/toast";
import { Inloggen } from "./Inloggen";

function toon() {
  const router = createMemoryRouter([{ path: "/inloggen", element: <Inloggen /> }, { path: "*", element: <p>elders</p> }], {
    initialEntries: ["/inloggen"],
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastBron>
        <RouterProvider router={router} />
      </ToastBron>
    </QueryClientProvider>,
  );
  return router;
}

const antwoord = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("S01 Inloggen", () => {
  it("toont de fout uit het ontwerp en het aantal resterende pogingen", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => antwoord(401, { fout: "onjuist", melding: "x", resterend: 2 })));
    toon();
    await userEvent.type(screen.getByLabelText("E-mailadres"), "kees.bakker@voorbeeld.nl");
    await userEvent.type(screen.getByLabelText("Wachtwoord", { exact: true }), "verkeerd");
    await userEvent.click(screen.getByRole("button", { name: "Inloggen" }));
    expect(await screen.findByText("E-mailadres of wachtwoord klopt niet.")).toBeTruthy();
    expect(screen.getByText(/Nog 2 pogingen/)).toBeTruthy();
  });

  it("gaat na het wachtwoord door naar de code (S34) en stuurt de zes cijfers in één keer", async () => {
    const fetch = vi.fn(async (url: string, _init?: RequestInit) => (url.endsWith("/inloggen") ? antwoord(200, { stap: "tweestap" }) : antwoord(401, { fout: "onjuist" })));
    vi.stubGlobal("fetch", fetch);
    toon();
    await userEvent.type(screen.getByLabelText("E-mailadres"), "kees.bakker@voorbeeld.nl");
    await userEvent.type(screen.getByLabelText("Wachtwoord", { exact: true }), "langs het veld demo");
    await userEvent.click(screen.getByRole("button", { name: "Inloggen" }));
    const vakken = await screen.findAllByLabelText(/Cijfer/);
    expect(vakken).toHaveLength(6);
    await userEvent.click(vakken[0]!);
    await userEvent.paste("123456");
    const laatste = fetch.mock.calls.at(-1)!;
    expect(laatste[0]).toContain("/v1/auth/tweestap");
    expect(JSON.parse(laatste[1]!.body as string)).toMatchObject({ code: "123456" });
    expect(await screen.findByText("Deze code klopt niet.")).toBeTruthy();
  });
});
