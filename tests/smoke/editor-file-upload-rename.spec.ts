import { FixtureDocumentFiles } from "../helpers/fixtureDocumentFiles";
import { expect, type Page, test } from "@playwright/test";
import {
	createFixtureDocumentRootCopy,
	openFixtureDocumentRootDesktopHarness,
	removeFixtureDocumentRootCopy,
} from "../helpers/fixtureDocumentRoot";

const PNG_BASE64 =
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAO+yK9sAAAAASUVORK5CYII=";
const TITLE = "Upload Rename Guard";
const FILENAME = "upload-rename-guard.md";
let tempDocumentRoot: string;
let fixtureFiles: FixtureDocumentFiles;

async function delayImageUploads(page: Page): Promise<void> {
  await page.evaluate(() => {
    const handlers = window.__mockHandlers;
    const saveImage = handlers?.save_image;
    const internals: unknown = Reflect.get(window, '__TAURI_INTERNALS__');
    if (!handlers || !saveImage || !internals || typeof internals !== 'object')
      throw new Error('Fixture vault is missing image upload APIs');
    const uploadedAssets = new Map<string, string>();
    const state = { started: 0, completed: 0 };
    Reflect.set(window, '__inkUploadFixture', state);
    Object.assign(internals, {
      convertFileSrc: (path: string) => {
        const url = uploadedAssets.get(path);
        if (!url) throw new Error('Unknown uploaded fixture asset');
        return url;
      },
    });
    handlers.save_image = async (args) => {
      if (!args || typeof args !== 'object' || !('data' in args) || typeof args.data !== 'string')
        throw new Error('Image upload is missing its bytes');
      state.started += 1;
      await new Promise(resolve => window.setTimeout(resolve, 4_000));
      const savedPath: unknown = await saveImage(args);
      if (typeof savedPath !== 'string') throw new Error('Image upload did not return a path');
      uploadedAssets.set(savedPath, `data:image/png;base64,${args.data}`);
      state.completed += 1;
      return savedPath;
    };
  });
}

async function createUntitledDocument(page: Page): Promise<void> {
	await page.getByRole("button", { name: "New document", exact: true }).first().click();
	await expect(page.getByRole("tab", { name: /untitled-document-.*\.md/i })).toBeVisible();
	const paragraph = page.locator('.bn-editor [data-content-type="paragraph"]').last();
	await expect(paragraph).toBeVisible();
	await paragraph.click();
}

test.beforeEach(async ({ page }, testInfo) => {
	testInfo.setTimeout(60_000);
	tempDocumentRoot = createFixtureDocumentRootCopy();
	fixtureFiles = new FixtureDocumentFiles(tempDocumentRoot);
	await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot);
});

test.afterEach(() => removeFixtureDocumentRootCopy(tempDocumentRoot));

test("@smoke delayed slash-menu upload survives an untitled-note rename", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await delayImageUploads(page);
	await createUntitledDocument(page);

	await page.keyboard.type(TITLE);
	await expect(page.locator(".bn-editor")).toContainText(TITLE);
	await page.keyboard.press("Enter");
	await page.keyboard.type("/image");
	await page.getByRole("option", { name: /Image/i }).click();

	const fileInput = page.locator('input[type="file"]');
	await expect(fileInput).toBeAttached();
	await fileInput.setInputFiles({
		name: "race.png",
		mimeType: "image/png",
		buffer: Buffer.from(PNG_BASE64, "base64"),
	});

  await expect.poll(() => page.evaluate(() => Reflect.get(window, '__inkUploadFixture').started)).toBe(1);
  expect(await page.evaluate(() => Reflect.get(window, '__inkUploadFixture').completed)).toBe(0);
	await page.getByRole("button", { name: "Document actions", exact: true }).click();
	await page.getByRole("menuitem", { name: "Rename filename", exact: true }).click();
	await page.getByRole("textbox", { name: "Filename", exact: true }).fill("upload-rename-guard");
	await page.getByRole("button", { name: "Rename", exact: true }).click();
	await expect(page.getByRole("tab", { name: FILENAME, exact: true })).toBeVisible();
	await expect
		.poll(() => fixtureFiles.read(`${tempDocumentRoot}/${FILENAME}`))
		.toContain(TITLE);
  await expect.poll(() => page.evaluate(() => Reflect.get(window, '__inkUploadFixture').completed), { timeout: 10_000 }).toBe(1);

	await expect(page.locator(".bn-editor img")).toBeVisible();
	await page.locator('.bn-editor [data-content-type="paragraph"]').last().click();
	await page.keyboard.type("Editor remains usable.");
	await expect(page.locator(".bn-editor")).toContainText("Editor remains usable.");
  await expect.poll(() => fixtureFiles.read(`${tempDocumentRoot}/${FILENAME}`)).toContain('Editor remains usable.');
  await expect.poll(() => fixtureFiles.read(`${tempDocumentRoot}/${FILENAME}`)).toContain(PNG_BASE64);
	expect(errors).toEqual([]);
});
