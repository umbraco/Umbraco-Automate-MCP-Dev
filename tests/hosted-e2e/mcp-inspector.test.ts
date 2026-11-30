/**
 * MCP Inspector E2E tests.
 *
 * Drives the MCP Inspector UI through the full OAuth flow, verifies the tools
 * list — the Automate tools and the CMS tools chained in-process from
 * `@umbraco-cms/mcp-dev` (prefixed `cms--`) — and executes a tool call on each.
 *
 * Two consent screens are covered:
 * - The default (ENABLE_CONSENT_TOOL_SELECTION unset), as in the editor MCP: no
 *   tool checkboxes, and the user gets every Automate and chained CMS tool.
 * - ENABLE_CONSENT_TOOL_SELECTION=true: mode/collection/slice checkboxes. There
 *   the chained CMS tools are opt-in — `@umbraco-cms/mcp-hosted` registers them
 *   only for the CMS modes ticked (`cms:<mode>`), and ticking only CMS modes
 *   hides the Automate tools — so tests that need both tick an Automate mode
 *   and a CMS mode.
 * - DISABLE_MCP_CHAINING=true: Automate tools only, as over stdio.
 *
 * Prerequisites:
 * - The demo site running (`npm run start:umbraco`), with the hosted OAuth
 *   client from demo-site/McpOAuthComposer.cs. Its URLs are set in
 *   helpers/worker-setup.ts and can be overridden with E2E_UMBRACO_BASE_URL /
 *   E2E_UMBRACO_SERVER_URL.
 * - Worker and Inspector started automatically in beforeAll
 *
 * Run: npm run test:e2e
 */

import { test, expect } from "@playwright/test";
import { startWorker, stopWorker } from "./helpers/worker-setup.js";
import {
  startInspector, connectInspector, handleOAuthFlow,
  getToolNames, callTool, type InspectorHandle,
} from "@umbraco-cms/mcp-hosted/testing";

// ============================================================================
// Tool lists and consent choices
// ============================================================================

const AUTOMATE_TOOLS = [
  "get-server-info",
  "list-automations",
  "list-connections",
  "list-catalogue-triggers",
  "create-automation",
  "delete-connection",
];

// Chained from @umbraco-cms/mcp-dev by registerChainedTools in worker.ts.
const CMS_TOOLS = [
  "cms--get-server-information",
  "cms--get-server-status",
  "cms--get-document-root",
  "cms--get-document-type-root",
  "cms--get-data-type-root",
  "cms--create-data-type",
  "cms--delete-data-type",
];

const ALL_TOOLS = [...AUTOMATE_TOOLS, ...CMS_TOOLS];

// Every Automate mode, plus the CMS modes holding CMS_TOOLS (system: server;
// content: document; content-modeling: document-type, data-type).
const AUTOMATE_AND_CMS_MODES = [
  "umbraco-server",
  "automate",
  "cms:system",
  "cms:content",
  "cms:content-modeling",
];

// The demo site's unattended-install admin (demo-site/appsettings.Development.json).
const CREDENTIALS = { email: "admin@test.com", password: "SecurePass1234" };

// ============================================================================
// Tests
// ============================================================================

test.afterEach(async ({ page }) => {
  const disconnectButton = page.getByRole("button", { name: "Disconnect" });
  if (await disconnectButton.isVisible().catch(() => false)) {
    await disconnectButton.click();
  }
});

test.describe("MCP Inspector E2E: default consent screen", () => {
  let workerUrl: string;
  let inspector: InspectorHandle;

  test.beforeAll(async () => {
    workerUrl = await startWorker();
    inspector = await startInspector({ client: 6284, proxy: 6287 });
  });

  test.afterAll(async () => {
    await inspector.stop();
    await stopWorker();
  });

  test("no tool selection; every Automate and chained CMS tool", async ({ page }) => {
    test.setTimeout(120000);

    const oauthPage = await connectInspector(page, workerUrl, inspector.url);
    await oauthPage.locator('button[value="approve"]').waitFor();
    expect(await oauthPage.locator(".mode-checkbox").count()).toBe(0);
    expect(await oauthPage.locator('input[name="readOnly"]').count()).toBe(0);
    await handleOAuthFlow(page, oauthPage, undefined, CREDENTIALS);

    const tools = await getToolNames(page, ALL_TOOLS);
    for (const tool of ALL_TOOLS) {
      expect(tools).toContain(tool);
    }
  });

  test("execute an Automate tool and a chained CMS tool", async ({ page }) => {
    test.setTimeout(120000);

    const oauthPage = await connectInspector(page, workerUrl, inspector.url);
    await handleOAuthFlow(page, oauthPage, undefined, CREDENTIALS);

    const tools = await getToolNames(page, ALL_TOOLS);
    expect(tools).toContain("list-automations");
    expect(tools).toContain("cms--get-server-status");

    // Calls the Automate Management API with the signed-in user's token.
    const automateResult = await callTool(page, "list-automations", "total");
    expect(automateResult).toContain('"total"');

    // `serverStatus` only appears in this tool's response (a 401 would come back
    // as an error instead), so this proves the chained CMS client carries the
    // signed-in user's token.
    const cmsResult = await callTool(page, "cms--get-server-status", "serverStatus");
    expect(cmsResult).toContain('"serverStatus"');
  });
});

test.describe("MCP Inspector E2E: DISABLE_MCP_CHAINING=true", () => {
  let workerUrl: string;
  let inspector: InspectorHandle;

  test.beforeAll(async () => {
    workerUrl = await startWorker({ DISABLE_MCP_CHAINING: "true" });
    inspector = await startInspector({ client: 6284, proxy: 6287 });
  });

  test.afterAll(async () => {
    await inspector.stop();
    await stopWorker();
  });

  test("Automate tools only, no chained CMS tools", async ({ page }) => {
    test.setTimeout(120000);

    const oauthPage = await connectInspector(page, workerUrl, inspector.url);
    await handleOAuthFlow(page, oauthPage, undefined, CREDENTIALS);

    const tools = await getToolNames(page, ALL_TOOLS);
    for (const tool of AUTOMATE_TOOLS) {
      expect(tools).toContain(tool);
    }
    for (const tool of CMS_TOOLS) {
      expect(tools).not.toContain(tool);
    }
  });
});

test.describe("MCP Inspector E2E: ENABLE_CONSENT_TOOL_SELECTION=true", () => {
  let workerUrl: string;
  let inspector: InspectorHandle;

  test.beforeAll(async () => {
    workerUrl = await startWorker({ ENABLE_CONSENT_TOOL_SELECTION: "true" });
    inspector = await startInspector({ client: 6284, proxy: 6287 });
  });

  test.afterAll(async () => {
    await inspector.stop();
    await stopWorker();
  });

  test("connect and list the Automate and chained CMS tools", async ({ page }) => {
    test.setTimeout(120000);

    const oauthPage = await connectInspector(page, workerUrl, inspector.url);
    await handleOAuthFlow(page, oauthPage, { checkModes: AUTOMATE_AND_CMS_MODES }, CREDENTIALS);

    const tools = await getToolNames(page, ALL_TOOLS);
    for (const tool of ALL_TOOLS) {
      expect(tools).toContain(tool);
    }
  });

  test("CMS tools are opt-in: none without a CMS mode ticked", async ({ page }) => {
    test.setTimeout(120000);

    const oauthPage = await connectInspector(page, workerUrl, inspector.url);
    await handleOAuthFlow(page, oauthPage, undefined, CREDENTIALS);

    const tools = await getToolNames(page, ALL_TOOLS);
    for (const tool of AUTOMATE_TOOLS) {
      expect(tools).toContain(tool);
    }
    for (const tool of CMS_TOOLS) {
      expect(tools).not.toContain(tool);
    }
  });

  test("consent screen mode filtering", async ({ page }) => {
    test.setTimeout(120000);

    const oauthPage = await connectInspector(page, workerUrl, inspector.url);
    await handleOAuthFlow(page, oauthPage, { checkModes: ["automate"] }, CREDENTIALS);

    const tools = await getToolNames(page, ALL_TOOLS);

    // Only the automate mode's collections should be present
    expect(tools).toContain("list-automations");
    expect(tools).toContain("list-catalogue-triggers");
    expect(tools).not.toContain("get-server-info");
    expect(tools).not.toContain("cms--get-document-root");
  });

  test("readOnly toggle excludes write tools, Automate and chained CMS", async ({ page }) => {
    test.setTimeout(120000);

    const oauthPage = await connectInspector(page, workerUrl, inspector.url);
    await handleOAuthFlow(page, oauthPage, { checkModes: AUTOMATE_AND_CMS_MODES, checkReadOnly: true }, CREDENTIALS);

    const tools = await getToolNames(page, ALL_TOOLS);

    // Write tools should be excluded
    expect(tools).not.toContain("create-automation");
    expect(tools).not.toContain("delete-connection");
    expect(tools).not.toContain("cms--create-data-type");
    expect(tools).not.toContain("cms--delete-data-type");

    // Read-only tools should remain
    expect(tools).toContain("list-automations");
    expect(tools).toContain("get-server-info");
    expect(tools).toContain("cms--get-document-root");
  });
});
