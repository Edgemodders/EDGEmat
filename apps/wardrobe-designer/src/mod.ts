// Wardrobe Designer (design, "Wardrobe Designer"), W1: restyle what V wears by words. It reads what V
// wears and V's body from the game, finds each item in EDGEmat's item index, describes the picked item's
// layered materials with EDGEmat's core over REDnode's REDbridge, and asks REDagent for a recipe. The
// recipe is applied with mat_edit's checks into a work project in the app's data folder, packed, and
// swapped into the running game, where V and the inventory's preview show it at once. Restore puts the
// game's look back. W2: a print or pattern in the words becomes a texture made by the player's Gemini key
// (REDnode's shared keys), over the whole material the planner picks.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { agent, api, archives, game, kernel, pkg, secrets, ui, type ButtonProps, type GameRef, type TitleButton, type UiNode, type UiWindow } from "rednode";
import type { BridgeClient } from "../../../extensions/edgemat/src/core/bridgeClient";
import { defaultCacheDir } from "../../../extensions/edgemat/src/core/config";
import { loadItems, type ItemEntry, type ItemLook } from "../../../extensions/edgemat/src/core/find";
import { bridgeOver } from "../../../extensions/edgemat/src/core/kernelBridge";
import { generateTexture } from "../../../extensions/edgemat/src/core/imageServices";
import { buildLibrary, isCurrent, loadLibrary, type Library } from "../../../extensions/edgemat/src/core/library";
import { imageAsPng } from "../../../extensions/edgemat/src/core/material";
import { applyPatterns, applyRecipe, describeLook, RestyleBrief, type Look, type PatternImage, type Recipe } from "../../../extensions/edgemat/src/core/restyle";
import { materialSlug } from "../../../extensions/edgemat/src/core/material";
import { writePng } from "../../../extensions/edgemat/src/core/maps";
import { loadReshape, reshapeBack, reshapeChange, reshapeFit, reshapeModel, reshapeOnDark, reshapeViews, ReshapeDark, ReshapeDefaults, type ReshapeViews } from "../../../extensions/edgemat/src/core/reshape";
import { Tripo } from "../../../extensions/edgemat/src/core/tripo";

/**
 * Where V wears clothing: the attachment slots on V's body, so the window lists what V visibly wears,
 * with the words it shows. The base game's slots, then Equipment-EX's outfit slots when it is installed
 * (its EquipmentEx.reds, OutfitSlots()): with its outfit on, Equipment-EX hides the base equipment and
 * wears the outfit's items in these, so the game's equipment system names items V is not wearing.
 */
const BaseSlots: [string, string][] = [
  ["AttachmentSlots.Head", "Head"],
  ["AttachmentSlots.Eyes", "Face"],
  ["AttachmentSlots.Torso", "Outer torso"],
  ["AttachmentSlots.Chest", "Inner torso"],
  ["AttachmentSlots.Legs", "Legs"],
  ["AttachmentSlots.Feet", "Feet"],
  ["AttachmentSlots.Outfit", "Outfit"],
];
const ExSlots: [string, string][] = [
  "Head", "Balaclava", "Mask", "Glasses", "Eyes", "EyeLeft", "EyeRight", "Wreath", "EarLeft", "EarRight",
  "Neckwear", "NecklaceTight", "NecklaceShort", "NecklaceLong", "TorsoUnder", "TorsoInner", "TorsoMiddle", "TorsoOuter", "TorsoAux",
  "Back", "Waist", "ShoulderLeft", "ShoulderRight", "ElbowLeft", "ElbowRight", "WristLeft", "WristRight",
  "Hands", "HandLeft", "HandRight", "HandPropLeft", "HandPropRight", "FingersLeft", "FingersRight", "FingernailsLeft", "FingernailsRight",
  "LegsInner", "LegsMiddle", "LegsOuter", "ThighLeft", "ThighRight", "KneeLeft", "KneeRight", "AnkleLeft", "AnkleRight",
  "Feet", "ToesLeft", "ToesRight", "ToenailsLeft", "ToenailsRight", "BodyUnder", "BodyInner", "BodyMiddle", "BodyOuter",
].map((n) => [`OutfitSlots.${n}`, n.replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`)]);

/** The most layered materials described for one item, so a plan stays quick and cheap. */
const MaxMaterials = 4;

/** The word in restyled setups' names: ...\ml_x_wardrobe.mlsetup. */
const Suffix = "wardrobe";

/** The archive's name, in archive\pc\mod once swapped in. */
const ModName = "WardrobeDesigner";

// EDGEmat's own cache, so the item index and the material library EDGEmat built are used again.
const dir = defaultCacheDir();

// The work project (a WolvenKit-shaped folder) and the packed archive, in the app's data folder.
const archiveDir = path.join(pkg.dataDir, "work", "source", "archive");
const packedDir = path.join(pkg.dataDir, "packed");
const stateFile = path.join(pkg.dataDir, "restyles.json");
const settingsFile = path.join(pkg.dataDir, "settings.json");

/**
 * Which image service makes patterns: OpenAI's GPT Image by default, the one Reshape uses too, so a
 * player needs one image key for both (owner, 2026-11-02); Gemini when the player switches.
 */
type ImageService = "openai" | "gemini";
const ServiceNames: Record<ImageService, string> = { openai: "GPT Image", gemini: "Gemini" };
const KeyHelp: Record<ImageService, string> = { openai: "OpenAI key (platform.openai.com > API keys)", gemini: "Google Gemini key (aistudio.google.com > Get API key)" };
let patternService: ImageService = (() => {
  try {
    const s = JSON.parse(fs.readFileSync(settingsFile, "utf8")) as { patterns?: string };
    return s.patterns === "gemini" ? "gemini" : "openai";
  } catch {
    return "openai";
  }
})();

interface Worn {
  slot: string;
  label: string;
  item?: ItemEntry;
  /** The TweakDB id as the game gives it, when the item is not in the index. */
  hash?: string;
}

/** What the work project holds: each restyled item's files, and game files copied in only to undo one. */
interface State {
  restyles: Record<string, Restyle>;
  originals: string[];
  /** Each item's Make its, newest last, so Back can take a made shape off V again. */
  made: Record<string, Made[]>;
}

interface Restyle {
  name: string | null;
  words: string[];
  files: string[];
  when: string;
}

/**
 * One Make it: the change it made (by its picture), the item's record before it, the files it wrote, and
 * copies of those the project held before (in `saved`, at their game paths). A written file not copied
 * was the game's own. Dropped by a restyle or Restore of the item, which build on it or take it all away.
 */
interface Made {
  sheet: string;
  had: Restyle | null;
  written: string[];
  copied: string[];
  saved: string;
}

// ---------- the window ----------

const status = ui.text("Waiting for V to be in the world...", { tone: "dim" });
/**
 * What V wears, one option for each piece (REDnode 0.68.0's dropdown): with Equipment-EX, V can wear a
 * dozen pieces or more, too many for buttons. Each option's value is its slot, which stays the same
 * across a Refresh; its options follow what V wears (labelSlots).
 */
const NoPick = "Pick a piece of clothing V wears";
const slotSelect = ui.select("Clothing", [], { placeholder: "Reading what V wears...", value: "", disabled: true, onChange: (slot) => void pickSlot(slot) });
const picked = ui.text("Pick a piece of clothing V wears.", { tone: "dim" });
/**
 * Under the dropdown as well as in the title bar (the owner, 2026-11-28, did not find the title bar's
 * icon). The list follows V's clothes by itself every few seconds; this reads them at once.
 */
const refreshButton = ui.button("Refresh the list", () => void (busy ? undefined : readWorn()), { variant: "ghost" });
let words = "";
const wordsInput = ui.input({ label: "How should it look?", placeholder: "red leather, yellow denim...", onChange: (v) => (words = v), onSubmit: (v) => { words = v; void restyle(); } });
const restyleButton = ui.button("Restyle", () => void restyle(), { disabled: true });
const restoreButton = ui.button("Restore", () => void restore(), { variant: "ghost", disabled: true });
// No fixed height: the log fills what the window has left (at least 160 px, the window scrolls below
// that), so the window ends at its own bottom edge with nothing of the game showing under its content.
const log = ui.list({ keep: 1000 });
/**
 * Under the status line while the app works (owner, 2026-11-27: Restyle and Reshape take seconds to
 * minutes, and the window should show it is still working). It slides while a step's length is not
 * known and fills with Tripo's percentage; its label counts the time each second and says what the
 * step usually takes. Only in the main view while busy (setBusy).
 */
const working = ui.progress(null, { label: "" });
const patternsButton = ui.button(`Patterns: ${ServiceNames[patternService]}`, () => switchPatterns(), { variant: "ghost" });

function switchPatterns(): void {
  patternService = patternService === "openai" ? "gemini" : "openai";
  patternsButton.set({ label: `Patterns: ${ServiceNames[patternService]}` });
  try {
    fs.mkdirSync(pkg.dataDir, { recursive: true });
    fs.writeFileSync(settingsFile, JSON.stringify({ patterns: patternService }, null, 2));
  } catch (e) {
    say(`Saving the setting failed: ${message(e)}`);
  }
  say(`Patterns are now made with ${ServiceNames[patternService]} (your ${KeyHelp[patternService]})`);
}

// Reshape (W3): the picked item's shape changed by words, through pictures, then made 3D.
let shapeWords = "";
const shapeText = ui.text("Pick a piece of clothing, then press Reshape to see it from four sides.", { tone: "dim" });
const shapeInput = ui.input({ label: "Change its shape", placeholder: "make the brim twice as wide...", onChange: (v) => (shapeWords = v), onSubmit: (v) => { shapeWords = v; void changeShape(); } });
const reshapeButton = ui.button("Reshape", () => void startReshape(), { variant: "ghost", disabled: true });
const changeButton = ui.button("Change", () => void changeShape(), { disabled: true });
const backButton = ui.button("Back", () => backShape(), { variant: "ghost", disabled: true });
const makeButton = ui.button("Make it", () => void makeShape(), { variant: "ghost", disabled: true });
// The pictures, side by side (ui.image, REDnode 0.55.0); a click shows one larger. The manifest needs
// 0.68.0, so the guard matters only for a development copy on an older REDnode: the shape line
// then says where they are instead.
const canShow = typeof ui.image === "function";
/** A dark square, for a picture slot before there is a picture (an empty path shows an error). */
const blank = `data:image/png;base64,${writePng({ width: 4, height: 4, data: new Uint8Array(Array.from({ length: 16 }, () => [...ReshapeDark, 255]).flat()) }).toString("base64")}`;
/** A picture as the window shows it: on a dark background (the picture itself stays white for the AI and the fit). */
function shown(sheet: string): string {
  try {
    return reshapeOnDark(sheet);
  } catch (e) {
    say(`Could not darken ${path.basename(sheet)}: ${(e as Error).message}`);
    return sheet;
  }
}
const beforeImage = canShow ? ui.image!(blank, { width: 136, alt: "As it is, from four sides", onClick: () => showLarger("before") }) : undefined;
const afterImage = canShow ? ui.image!(blank, { width: 136, alt: "Changed, from four sides", onClick: () => showLarger("after") }) : undefined;
const largerImage = canShow ? ui.image!(blank, { width: 440, alt: "Larger", onClick: () => openMain(true) }) : undefined;
const largerText = ui.text("", { tone: "dim" });

/**
 * One of the two pictures larger, in the main window's place (its picture view), with Back. It opened a
 * window of its own before, which the Reshape test of 2026-11-16 never saw open (cause not found); one
 * window, its content changed in place (REDnode 0.57.0), is also how the keys view works.
 */
function showLarger(which: "before" | "after"): void {
  const v = shape;
  if (!v || !largerImage) return;
  const last = v.changes.at(-1);
  const file = which === "before" ? v.sheet : last?.sheet ?? v.sheet;
  largerImage.set({ src: shown(file), alt: which === "before" ? "As it is" : "Changed" });
  largerText.set({ text: `${which === "before" || !last ? "As it is" : `Changed: "${last.words}"`}. Front and left side above, back and right side below. Click it or press Back to go back.` });
  show("picture", [largerText, largerImage, ui.button("Back", () => openMain(true), { variant: "ghost" })]);
}

// ---------- the window's views ----------
// One window, three views: the keys (first, while a key is missing), the main view, and one picture
// larger. A view change sets the open window's content in place (REDnode 0.57.0, #38): the same
// place and size, no flicker.

// Shorter than before (900): the Reshape test of 2026-11-16 found it running off the bottom of the
// screen. Refresh and Keys are in the title bar, the dropdown takes one line, and the log fills the rest.
const WindowSize = { width: 480, height: canShow ? 820 : 660 };
type View = "main" | "keys" | "picture";
let view: View | undefined;
let mainWindow: UiWindow | undefined;
const Titles: Record<View, string> = { main: "Wardrobe Designer", keys: "Wardrobe Designer: your keys", picture: "Wardrobe Designer: the picture" };
const mainTitleButtons = (): TitleButton[] => [
  { id: "refresh", label: "Refresh: read what V wears again", icon: "refresh", onClick: () => void (busy ? undefined : readWorn()) },
  { id: "keys", label: "Your keys", icon: "key", onClick: () => void openKeys() },
];

/** Whether the main view shows the two pictures: only once there are some (showShape). */
let pictures = false;

/**
 * The main view: the dropdown of what V wears, then Restyle and Reshape, then the log. The log takes at
 * least 160 px, and past the window's height the whole window scrolls and cuts it off (EDGEweb's run,
 * 2026-12-30). So nothing is shown that says nothing: no empty picture boxes, with the pictures no line
 * that repeats the piece's name, and no refresh button while it could not be pressed.
 */
function mainView() {
  return [
    status,
    ...(busy ? [working] : []),
    slotSelect,
    ...(busy ? [] : [ui.row(refreshButton)]),
    ...(pictures ? [] : [picked]),
    wordsInput,
    ui.row(restyleButton, restoreButton, patternsButton),
    ...(pictures ? [] : [ui.heading("Reshape")]),
    shapeText,
    ...(pictures && beforeImage && afterImage ? [ui.row(beforeImage, afterImage)] : []),
    shapeInput,
    ui.row(reshapeButton, changeButton, backButton, makeButton),
    log,
  ];
}

/**
 * The window is made once and kept. When the player closes it, REDnode keeps it as it is, a set() still
 * changes it, and the app's key (F11 in the owner's test) shows it again without telling the app: the
 * window's `closed` turns false. The test of 2026-11-28 found the list stale after a close and F11, since
 * the app had dropped the window on close and so stopped watching V's clothes for good.
 */
function show(next: View, children: UiNode<any>[]): void {
  view = next;
  const titleButtons = next === "main" ? mainTitleButtons() : [];
  if (mainWindow) return mainWindow.set({ title: Titles[next], titleButtons, children });
  mainWindow = ui.window({
    id: "main",
    title: Titles[next],
    ...WindowSize,
    anchor: "left",
    x: 40,
    titleButtons,
    children,
  });
}

/**
 * The main view, made again (its item buttons follow what V wears). Only while it is the view, unless
 * `force`: not over the keys view. A window the player closed takes it too and stays closed.
 */
function openMain(force = false): void {
  if (view !== "main" && !force) return;
  show("main", mainView());
}

const say = (line: string) => {
  log.push(line);
  console.log(line);
};
const seconds = (since: number) => `${((Date.now() - since) / 1000).toFixed(1)} s`;
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const failed = (what: string, e: unknown) => {
  say(`${what} failed: ${message(e)}`);
  status.set({ text: `${what} failed: ${message(e)}`, tone: "danger" });
};

/** One thing at a time: a restyle or restore turns the buttons off until it is done. */
let busy = false;
const setBusy = (on: boolean) => {
  const was = busy;
  busy = on;
  restyleButton.set({ disabled: on || !current });
  restoreButton.set({ disabled: on || !current || !readState().restyles[current.item.id] });
  slotSelect.set({ disabled: on || !worn.some((w) => w.item) });
  refreshButton.set({ disabled: on });
  shapeButtons();
  if (on === was) return;
  clearInterval(workTimer);
  workTimer = undefined;
  if (on) {
    workSince = Date.now();
    workAbout = undefined;
    workPct = null;
    drawWork();
    workTimer = setInterval(drawWork, 1000);
  }
  // The bar comes and goes with the main view made again; typed words stay (an input keeps its value).
  openMain();
};

let workSince = 0;
let workTimer: ReturnType<typeof setInterval> | undefined;
/** What the step under way usually takes, and how much of it is done when the service says (Tripo). */
let workAbout: string | undefined;
let workPct: number | null = null;

function drawWork(): void {
  const s = Math.round((Date.now() - workSince) / 1000);
  const time = s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
  working.set({ value: workPct, label: `Working: ${time} so far${workAbout ? `; this step usually takes ${workAbout}` : ""}` });
}

/**
 * A step of the work under way: the status line says it, and the progress bar what it usually takes
 * (`about`) and its percentage when known (`pct`, else the bar slides).
 */
function step(text: string, about?: string, pct: number | null = null): void {
  status.set({ text, tone: "dim" });
  workAbout = about;
  workPct = pct;
  if (busy) drawWork();
}

// ---------- the work project's record ----------

function readState(): State {
  try {
    const s = JSON.parse(fs.readFileSync(stateFile, "utf8")) as State;
    return { restyles: s.restyles ?? {}, originals: s.originals ?? [], made: s.made ?? {} };
  } catch {
    return { restyles: {}, originals: [], made: {} };
  }
}

/** Forgets an item's Make its (a restyle builds on the made shape; Restore takes it all away). */
function dropMade(s: State, itemId: string): void {
  for (const m of s.made[itemId] ?? []) fs.rmSync(m.saved, { recursive: true, force: true });
  delete s.made[itemId];
}

function writeState(s: State): void {
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify(s, null, 2));
}

const sameFile = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const removeFile = (gamePath: string) => fs.rmSync(path.join(archiveDir, gamePath), { force: true });

// ---------- REDbridge, the item index and the library ----------

let bridge: Promise<BridgeClient> | undefined;
const getBridge = () =>
  (bridge ??= kernel.bridge().then((b) => {
    say(b.version ? `REDbridge ${b.version}, from REDnode` : "REDbridge, from REDnode");
    return bridgeOver((method, params) => b.call(method, params));
  }));

let items: Promise<Map<string, ItemEntry>> | undefined;
const getItems = () =>
  (items ??= (async () => {
    const t = Date.now();
    const list = await loadItems(await getBridge(), dir);
    say(`Item index: ${list.length} clothing items, ${seconds(t)}`);
    return new Map(list.map((i) => [tweakDbId(i.id), i]));
  })());

/**
 * EDGEmat's material library: the one EDGEmat built, when it matches the game; else built here from
 * the player's game, once and again after a game update (about half a minute), so a player needs no
 * EDGEmat in VS Code.
 */
let library: Promise<Library> | undefined;
const getLibrary = () =>
  (library ??= (async () => {
    const b = await getBridge();
    const had = loadLibrary(dir);
    if (had && (await isCurrent(had, b))) return had;
    const t = Date.now();
    const why = had ? "The game was updated: building the material library again" : "Building the material library from your game, once";
    status.set({ text: `${why} (about half a minute)...`, tone: "dim" });
    say(`${why}...`);
    let shown = 0;
    const lib = await buildLibrary(b, dir, (step, done, total) => {
      if (total && done !== undefined && Date.now() - shown > 5000) {
        shown = Date.now();
        say(`  ${step} ${done} of ${total}`);
      }
    });
    say(`Material library: ${lib.templates.length} surfaces, ${lib.microblends.length} microblends, in ${seconds(t)}`);
    return lib;
  })().catch((e) => {
    library = undefined;
    throw e;
  }));

/** A TweakDB id as the game shows it: the name's length and its CRC32, as 0x + 16 hex digits. */
function tweakDbId(name: string): string {
  const crc = zlib.crc32(Buffer.from(name, "utf8")).toString(16).padStart(8, "0");
  return `0x${name.length.toString(16).padStart(8, "0")}${crc}`.toUpperCase().replace(/^0X/, "0x");
}

// ---------- what V wears ----------

let worn: Worn[] = [];
let body: ItemLook["body"] = "any";
let current: Look | undefined;
let pickedSlot: number | undefined;

/** Thrown while the game is still putting V together after a load: worth a try again. */
class NotReady extends Error {}

type Ts = Awaited<ReturnType<typeof api.GameInstance.GetTransactionSystem>>;

/**
 * The item in each slot on a puppet, by its TweakDB id, a few calls at a time (each waits for the game
 * thread). Every slot is asked, Equipment-EX's too: a slot the game does not know (Equipment-EX not
 * installed) reads empty. Looking its slot record up in TweakDB first did not find it in the game, with
 * Equipment-EX 1.2.10 installed and its slots registered by TweakXL (2026-11-03).
 */
async function itemsInSlots(ts: Ts, puppet: unknown, slots: string[]): Promise<{ slot: string; id?: { id?: string }; hash?: string }[]> {
  const out: { slot: string; id?: { id?: string }; hash?: string }[] = [];
  for (let i = 0; i < slots.length; i += 16) {
    const part = slots.slice(i, i + 16);
    const ids = await Promise.all(
      part.map(async (slot) => {
        const item = await ts.GetItemInSlot(puppet, slot).catch(() => null);
        return item ? ((await item.GetItemID().catch(() => null)) as { id?: string } | null) : null;
      }),
    );
    part.forEach((slot, n) => {
      const id = ids[n] ?? undefined;
      const hash = id?.id && !/^0x0+$/i.test(String(id.id)) ? String(id.id).toUpperCase().replace(/^0X/, "0x") : undefined;
      out.push({ slot, id, hash });
    });
  }
  return out;
}
const AllSlots = [...BaseSlots, ...ExSlots];

/**
 * Whether Equipment-EX's outfit is on: then it hides every base slot's item (they stay equipped, so the base
 * slots still hold them) and V wears only what is in its own slots. Asked of its OutfitSystem
 * (`IsActive()`, Equipment-EX 1.2.10). Undefined when it cannot be asked (not installed): the base slots count.
 */
async function equipmentExActive(): Promise<boolean | undefined> {
  try {
    const systems = await api.GameInstance.GetScriptableSystemsContainer(game.instance);
    const outfits = await systems?.Get("EquipmentEx.OutfitSystem");
    return outfits ? !!(await outfits.IsActive()) : undefined;
  } catch {
    return undefined;
  }
}
const exSlot = (slot: string) => slot.startsWith("OutfitSlots.");

/**
 * Reads what V visibly wears, from the attachment slots on V's body (the base game's, and Equipment-EX's
 * when it is installed), and makes the main view's item buttons again. `soon`: just after a load, when the
 * game may not have dressed V yet, so a NotReady is passed on for readWornSoon to try again.
 */
async function readWorn(soon = false): Promise<void> {
  try {
    const t = Date.now();
    status.set({ text: "Reading what V wears...", tone: "dim" });
    const player = await api.GetPlayer(game.instance);
    if (!player) throw new NotReady("V is not in the world.");
    const ts = await api.GameInstance.GetTransactionSystem(game.instance);
    const gender = String(await player.GetResolvedGenderName());
    body = gender === "Female" ? "feminine" : gender === "Male" ? "masculine" : "any";
    const index = await getItems();
    const restyled = readState().restyles;
    const found: Worn[] = [];
    const outfit = await equipmentExActive();
    const slots = outfit ? ExSlots : AllSlots;
    const held = await itemsInSlots(ts, player, slots.map(([slot]) => slot));
    wornKey = keyOf(held);
    held.forEach(({ slot, hash }, n) => {
      if (!hash || found.some((w) => w.hash === hash)) return;
      found.push({ slot, label: slots[n][1], hash, item: index.get(hash) });
    });
    const ex = outfit || found.some((w) => exSlot(w.slot));
    if (soon && !found.length) throw new NotReady("V wears nothing yet.");
    // The piece picked before stays picked while V still wears it in the same slot; else nothing is.
    const was = pickedSlot !== undefined ? worn[pickedSlot] : undefined;
    worn = found;
    const still = was?.item ? worn.findIndex((w) => w.slot === was.slot && w.item?.id === was.item?.id) : -1;
    if (still >= 0) pickedSlot = still;
    else if (was) unpick();
    say(`V (${body} body) wears ${worn.length} item(s)${outfit ? ", in Equipment-EX's outfit (the base slots it hides left out)" : ex ? ", with Equipment-EX's slots" : ""}, read in ${seconds(t)}`);
    for (const w of worn) say(`  ${w.label}: ${w.item ? `${w.item.name ?? "(no name)"}, ${w.item.id}${restyled[w.item.id] ? `, restyled: ${restyled[w.item.id].words.join(", then ")}` : ""}` : `${w.hash}, not in EDGEmat's item index`}`);
    status.set({ text: "Pick a piece. * marks one you restyled.", tone: "normal" });
    labelSlots();
  } catch (e) {
    if (soon && e instanceof NotReady) throw e;
    failed("Reading what V wears", e);
  }
}

/** After a load: reads what V wears once the game has dressed V, trying every 2 s for up to 30 s. */
async function readWornSoon(): Promise<void> {
  for (let tries = 1; ; tries++) {
    try {
      return await readWorn(true);
    } catch (e) {
      if (tries >= 15) return failed("Reading what V wears", e);
      status.set({ text: "Waiting for the game to finish loading V...", tone: "dim" });
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

/** What V wore at the last read: each slot with its item, so a change is seen. */
let wornKey = "";
const keyOf = (held: { slot: string; hash?: string }[]) => held.filter((h) => h.hash).map((h) => `${h.slot}=${h.hash}`).join(",");

/**
 * The window follows V's clothes without Refresh: every few seconds, while the main view shows and
 * nothing runs, V's slots are read quietly (about 0.3 s of game calls), and when an item came, went or
 * moved, what V wears is read again as Refresh does. REDnode sends no event when V's clothes change.
 * The Reshape test of 2026-11-16 found the buttons stale until Refresh.
 */
const WatchEvery = 4000;
let checking = false;
async function checkWorn(): Promise<void> {
  if (checking || busy || view !== "main" || !mainWindow || mainWindow.closed || !wornKey) return;
  checking = true;
  try {
    const player = await api.GetPlayer(game.instance);
    if (!player) return;
    const ts = await api.GameInstance.GetTransactionSystem(game.instance);
    const outfit = await equipmentExActive();
    const slots = outfit ? ExSlots : AllSlots;
    const now = keyOf(await itemsInSlots(ts, player, slots.map(([slot]) => slot)));
    if (now !== wornKey && !busy) {
      say("V's clothes changed: reading what V wears again");
      await readWorn();
    }
  } catch {
    // A load or a menu in the way: the next check tries again.
  } finally {
    checking = false;
  }
}
setInterval(() => void checkWorn(), WatchEvery);

/** An option's words: where V wears it, what it is, and * for an item restyled. */
function slotLabel(w: Worn): string {
  const name = w.item?.name ?? w.item?.id ?? "(not in the index)";
  return `${w.label}: ${name}${w.item && readState().restyles[w.item.id] ? " *" : ""}`;
}

/**
 * The dropdown follows what V wears: one option per piece, in the slots' order, naming it with * for one
 * restyled; a piece not in EDGEmat's item index is listed but cannot be picked. The picked one stays chosen.
 */
function labelSlots(): void {
  const any = worn.some((w) => w.item);
  slotSelect.set({
    options: worn.map((w) => ({ value: w.slot, label: slotLabel(w), disabled: !w.item })),
    value: pickedSlot !== undefined && worn[pickedSlot] ? worn[pickedSlot].slot : "",
    placeholder: worn.length ? `${NoPick} (${worn.length})` : "V wears nothing the window can restyle",
    disabled: busy || !any,
  });
}

/** The player picked a piece in the dropdown. */
function pickSlot(slot: string): void {
  const i = worn.findIndex((w) => w.slot === slot);
  if (i < 0 || busy) return labelSlots();
  void pick(i);
}

/** Nothing picked: after a Refresh finds the picked piece gone. */
function unpick(): void {
  pickedSlot = undefined;
  current = undefined;
  shape = undefined;
  showShape();
  picked.set({ text: "Pick a piece of clothing V wears.", tone: "dim" });
  restyleButton.set({ disabled: true });
  restoreButton.set({ disabled: true });
  shapeButtons();
}

// ---------- one item's materials ----------

async function pick(i: number, quiet = false): Promise<void> {
  const w = worn[i];
  if (!w?.item || (busy && !quiet)) return;
  const item = w.item;
  try {
    const t = Date.now();
    current = undefined;
    shape = undefined;
    showShape();
    pickedSlot = i;
    restyleButton.set({ disabled: true });
    restoreButton.set({ disabled: true });
    picked.set({ text: `${item.name ?? item.id}: reading its materials...`, tone: "dim" });
    const look = await describeLook(await getBridge(), await getLibrary(), dir, item, body, { archive: archiveDir, suffix: Suffix, max: MaxMaterials });
    for (const warning of look.warnings) say(`  ${warning}`);
    say(`${item.name ?? item.id} (${item.id}), ${look.body} look ${look.appearance}: ${look.meshes.length} mesh(es)`);
    for (const m of look.meshes) say(`  ${m.mesh}, look ${m.appearance}`);
    for (const m of look.materials) {
      say(`    ${m.name}: ${m.restyled ? `${m.target} (restyled)` : m.setup}`);
      if (m.pattern) say(`      wears the pattern "${m.wears?.words ?? "?"}", repeat ${m.wears?.repeat ?? "?"}; the layers below are hidden under it`);
      for (const l of m.layers) say(`      layer ${l.layer}: ${l.surface}, ${l.color ?? "no color"}${l.share === undefined ? "" : `, ${l.share}%`}`);
    }
    for (const o of look.other) say(`    ${o}`);
    current = look;
    // A reshape started on this item before (its pictures and changes) is picked up where it was.
    shape = loadReshape(reshapeWork(look));
    showShape();
    const restyled = readState().restyles[item.id];
    picked.set({ text: `${item.name ?? item.id}: ${look.materials.length} layered material(s)${restyled ? `, restyled${restyled.words.length > 1 ? ` ${restyled.words.length} times, last` : ""}: ${restyled.words.at(-1)}` : ""}, read in ${seconds(t)}`, tone: "normal" });
    say(`Read in ${seconds(t)}`);
    restyleButton.set({ disabled: busy || !look.materials.length });
    restoreButton.set({ disabled: busy || !restyled });
  } catch (e) {
    picked.set({ text: `${item.name ?? item.id}: could not read its materials`, tone: "danger" });
    failed("Reading the materials", e);
  }
}

// ---------- the plan ----------

const PlanPrompt = (want: string) =>
  [
    "You are the planner for EDGEmat's Wardrobe Designer, restyling a piece of clothing V wears in Cyberpunk 2077.",
    `The player wants: "${want}".`,
    RestyleBrief,
    'Answer with only one JSON object, no other text: {"materials": [{"setup": "<the setup as the context names it>", "edits": [{"layer": <index>, "surface": "<only if it changes>", "color": "<words, #rrggbb, or a preset of the layer\'s surface>", "roughness": "<optional words>", "microblend": "<optional>"}]}], "patterns": [{"setup": "<the setup>", "words": "<the pattern and its colors>", "repeat": <number>, "shine": "matte|satin|glossy"}], "notes": "<one or two plain sentences for the player>"}. Leave out patterns when the words ask for none.',
  ].join("\n");

/** What the planner gets: the item, V's body, and each layered material's shown layers. */
const planContext = (look: Look) => ({
  item: look.item,
  body: look.body,
  materials: look.materials.map((m) => ({ name: m.name, setup: m.setup, restyled: m.restyled || undefined, wears: m.pattern ? m.wears ?? {} : undefined, layers: m.layers })),
});

/** The JSON object in an answer, also when it is wrapped in a code block or a sentence. */
function parseRecipe(text: string): Recipe | undefined {
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;
  try {
    const r = JSON.parse(text.slice(start, end + 1)) as Recipe;
    if (!Array.isArray(r.materials) && !Array.isArray(r.patterns)) return undefined;
    return { ...r, materials: Array.isArray(r.materials) ? r.materials : [] };
  } catch {
    return undefined;
  }
}

async function plan(look: Look, want: string): Promise<Recipe | undefined> {
  const t = Date.now();
  step("Asking REDagent for a plan...", "a few seconds");
  say(`Plan: "${want}" for ${look.item.name ?? look.item.id}`);
  let text = "";
  const answer = await agent.ask(PlanPrompt(want), { context: planContext(look), onText: (piece) => (text += piece) });
  say(`REDagent answered in ${seconds(t)}, $${answer.cost.toFixed(3)}`);
  const recipe = parseRecipe(answer.text || text);
  if (!recipe) {
    say("The answer was not a JSON recipe:");
    for (const line of (answer.text || text).split(/\r?\n/)) say(`  ${line}`);
    status.set({ text: "REDagent did not answer with a recipe (see the log).", tone: "danger" });
    return undefined;
  }
  for (const m of recipe.materials ?? []) {
    say(`  ${m.setup}`);
    for (const e of m.edits ?? []) say(`    layer ${e.layer}: ${Object.entries(e).filter(([k]) => k !== "layer").map(([k, v]) => `${k} ${v}`).join(", ")}`);
  }
  for (const p of recipe.patterns ?? []) say(`  ${p.setup}: the pattern "${p.words}", repeat ${p.repeat ?? 4}, ${p.shine ?? "satin"}`);
  if (recipe.notes) say(`  Notes: ${recipe.notes}`);
  console.log(`recipe ${JSON.stringify(recipe)}`);
  return recipe;
}

// ---------- patterns ----------

/**
 * The player's key for an image service, through REDnode's shared keys: at once when this app is
 * allowed and a key is saved; else REDnode's own Key request window asks the player (to allow it, and
 * to paste a key when none is saved). Null when the player says no.
 */
async function imageKey(service: ImageService, why = `To make the pattern you asked for as a texture with ${ServiceNames[service]}, with your own key and credits`): Promise<string | null> {
  const key = await secrets.shared(service);
  if (key) return key;
  step(`REDnode is asking for your ${service === "openai" ? "OpenAI" : "Gemini"} key, in its own window...`);
  say(`${ServiceNames[service]} needs your ${KeyHelp[service]}: REDnode asks for it in its own window`);
  return secrets.askShared(service, { reason: why });
}

/** A pattern's image from the chosen service: a seamless texture from its words, as PNG. */
const patternImage = (service: ImageService, key: string): PatternImage => async (words) => {
  const t = Date.now();
  step(`${ServiceNames[service]} is making the pattern "${words}"...`, "about 15 s");
  const img = await generateTexture(service, words, { key });
  say(`  ${ServiceNames[service]} (${img.model}) made "${words}" in ${seconds(t)}`);
  const png = await imageAsPng(await getBridge(), img.bytes, img.mime.includes("jpeg") ? ".jpg" : ".png");
  return { png, made: { service: service === "openai" ? "OpenAI" : "Google Gemini", model: img.model, prompt: img.prompt, words } };
};

// ---------- restyle, pack and swap ----------


/**
 * Applies the item's appearance again on the inventory's preview of V, so it loads the swapped files.
 * REDnode does this after a swap only in the slots it refreshed on V, and with the inventory open the
 * game hides V's own items (they read empty_appearance_default), so nothing is refreshed: seen
 * 2026-10-30 with REDnode 0.48.1, without Equipment-EX. Returns the slot, or why there was none.
 */
async function refreshPreview(itemId: string): Promise<string> {
  const hash = tweakDbId(itemId).toLowerCase();
  const ts = await api.GameInstance.GetTransactionSystem(game.instance);
  const layer = await (await api.GameInstance.GetInkSystem())?.GetLayer("inkMenuLayer");
  const menu = await layer?.GetGameController();
  const preview = await menu?.GetPuppet("inventory");
  if (!preview) return "no preview (the inventory has not made one yet)";
  // Equipment-EX dresses the preview in its outfit slots too.
  for (const { slot, id } of await itemsInSlots(ts, preview, AllSlots.map(([s]) => s))) {
    if (id && String(id.id).toLowerCase() === hash) {
      await ts.ResetItemAppearance(preview, id);
      return slot;
    }
  }
  return "the preview does not wear it";
}

/**
 * Packs the work project and swaps it into the game; V and the inventory's preview show it at once.
 * `itemId`: the item restyled or restored, refreshed on the preview when REDnode did not.
 */
async function packAndSwap(itemId?: string): Promise<void> {
  const b = await getBridge();
  let t = Date.now();
  fs.mkdirSync(packedDir, { recursive: true });
  const packed = await b.pack(archiveDir, packedDir, ModName);
  say(`Packed ${packed.files} file(s), ${(packed.bytes / 1024 / 1024).toFixed(1)} MB, in ${seconds(t)}`);
  for (const w of packed.warnings) say(`  ${w}`);
  t = Date.now();
  const r = await archives.reload([packed.archive]);
  for (const f of r.failed) say(`  Not swapped: ${f.file}: ${f.why}`);
  if (!r.reloaded.length) throw new Error(`the archive was not swapped in${r.failed[0] ? `: ${r.failed[0].why}` : ""}.`);
  say(`Swapped in, ${seconds(t)}${r.refreshed?.length ? `; V refreshed: ${r.refreshed.map((x) => x.slot.replace(/^.*\./, "")).join(", ")}` : "; nothing on V refreshed (with the inventory open, the game shows V's items on the preview)"}${r.preview?.items.length ? "; the inventory's preview too" : r.preview?.note ? `; preview: ${r.preview.note}` : ""}`);
  if (itemId && !r.preview?.items.length) {
    try {
      const done = await refreshPreview(itemId);
      say(/^[A-Z]\w+\./.test(done) ? `  Refreshed it on the inventory's preview (${done.replace(/^.*\./, "")})` : `  Not refreshed on the preview: ${done}`);
    } catch (e) {
      say(`  Refreshing the inventory's preview failed: ${message(e)}`);
    }
  }
}

async function restyle(): Promise<void> {
  const want = words.trim();
  const look = current;
  if (busy) return;
  if (!look) return void status.set({ text: "Pick a piece of clothing first.", tone: "danger" });
  if (!want) return void status.set({ text: "Say how it should look first.", tone: "danger" });
  const t = Date.now();
  setBusy(true);
  try {
    const recipe = await plan(look, want);
    if (!recipe) return;
    step("Making the materials...");
    const t2 = Date.now();
    // The key before anything is written, so a pattern the player has no key for changes nothing.
    const patterns = recipe.patterns?.filter((p) => p?.setup && p?.words) ?? [];
    const service = patternService;
    const key = patterns.length ? await imageKey(service) : null;
    if (patterns.length && !key) {
      status.set({ text: `Patterns need your ${KeyHelp[service]}: nothing was changed. Try again to be asked once more.`, tone: "danger" });
      say(`No ${service === "openai" ? "OpenAI" : "Gemini"} key: nothing was changed`);
      return;
    }
    const r = await applyRecipe(await getBridge(), await getLibrary(), look, recipe, archiveDir, Suffix);
    for (const n of r.notes) say(`  ${n}`);
    const made = key ? await applyPatterns(await getBridge(), look, patterns, archiveDir, patternImage(service, key)) : undefined;
    for (const n of made?.notes ?? []) say(`  ${n}`);
    const written = [...r.written, ...(made?.written ?? [])];
    if (!r.changed.length && !made?.applied.length) {
      status.set({ text: `Nothing to change.${recipe.notes ? ` ${recipe.notes}` : ""}`, tone: "danger" });
      return;
    }
    const what = [...r.changed.map((c) => `${c.target}, layer(s) ${c.layers.join(", ")}`), ...(made?.applied ?? []).map((a) => `${a.material}: "${a.words}" x${a.repeat}`)];
    say(`Saved ${written.length} file(s) in ${seconds(t2)}: ${what.join("; ")}`);
    const s = readState();
    const had = s.restyles[look.item.id];
    const files = [...(had?.files ?? [])];
    for (const f of written) if (!files.some((x) => sameFile(x, f))) files.push(f);
    s.restyles[look.item.id] = { name: look.item.name, words: [...(had?.words ?? []), want], files, when: new Date().toISOString() };
    dropMade(s, look.item.id);
    // Game files copied in to undo an earlier restyle go now: this pack holds restyles again.
    const kept = Object.values(s.restyles).flatMap((x) => x.files);
    for (const f of s.originals) if (!kept.some((x) => sameFile(x, f))) removeFile(f);
    s.originals = [];
    writeState(s);
    step("Packing and swapping it in...", "a second or two");
    await packAndSwap(look.item.id);
    status.set({ text: `Restyled in ${seconds(t)}.${recipe.notes ? ` ${recipe.notes}` : ""}`, tone: "accent" });
    labelSlots();
    if (pickedSlot !== undefined) await pick(pickedSlot, true);
  } catch (e) {
    failed("Restyling", e);
  } finally {
    setBusy(false);
  }
}

// ---------- restore ----------

async function restore(): Promise<void> {
  const look = current;
  if (busy || !look) return;
  const s = readState();
  const rec = s.restyles[look.item.id];
  if (!rec) return void status.set({ text: `${look.item.name ?? look.item.id} is as the game made it.`, tone: "normal" });
  const t = Date.now();
  setBusy(true);
  try {
    step("Putting the game's look back...");
    delete s.restyles[look.item.id];
    dropMade(s, look.item.id);
    const kept = Object.values(s.restyles).flatMap((x) => x.files);
    const mine = rec.files.filter((f) => !kept.some((x) => sameFile(x, f)));
    for (const f of mine) removeFile(f);
    say(`Restore ${look.item.name ?? look.item.id}: removed ${mine.length} file(s) from the work project`);
    // The game's own meshes, unchanged, go in their place. REDswap clears the game's copies only of
    // the files the new archive holds, so a mesh just left out would keep its restyled copy until a
    // restart (seen 2026-10-30, REDswap 1.0.0). REDbridge reads only the game's archives, so these
    // are the originals. They stay until the next restyle; by then the game has the original loaded.
    const b = await getBridge();
    const meshes = mine.filter((f) => /\.mesh$/i.test(f));
    for (const mesh of meshes) {
      const out = path.join(archiveDir, mesh);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      await b.extract(mesh, out);
      if (!s.originals.some((x) => sameFile(x, mesh))) s.originals.push(mesh);
    }
    say(`  The archive holds the game's own ${meshes.length} mesh(es) in their place, until the next restyle`);
    writeState(s);
    await packAndSwap(look.item.id);
    status.set({ text: `Restored in ${seconds(t)}.`, tone: "accent" });
    labelSlots();
    if (pickedSlot !== undefined) await pick(pickedSlot, true);
  } catch (e) {
    failed("Restoring", e);
  } finally {
    setBusy(false);
  }
}

// ---------- reshape ----------

/** The reshape of the picked item: its pictures and changes, kept in the work project's raw folder. */
let shape: ReshapeViews | undefined;
const rawDir = path.join(pkg.dataDir, "work", "source", "raw");
const reshapeWork = (look: Look) => path.join(rawDir, "edgemat", "reshape", materialSlug(`${look.item.id} ${look.body}`));
const tripoCredits = ReshapeDefaults.credits.model + ReshapeDefaults.credits.retopology;
/** Make it asks to be pressed twice: it spends the player's Tripo credits. */
let confirmMake = false;

function shapeButtons(): void {
  reshapeButton.set({ disabled: busy || !current });
  changeButton.set({ disabled: busy || !shape });
  backButton.set({ disabled: busy || !shape?.changes.length });
  makeButton.set({ disabled: busy || !shape?.changes.length || !shape.fit.ok, label: confirmMake ? `Sure? About ${tripoCredits} Tripo credits` : "Make it", variant: confirmMake ? "danger" : "ghost" });
}

/** The shape line and the pictures: the item as it is, and its latest change. */
function showShape(): void {
  const v = shape;
  const last = v?.changes.at(-1);
  if (!v || !current) {
    shapeText.set({ text: current ? "Press Reshape to see it from four sides." : "Pick a piece of clothing, then press Reshape to see it from four sides.", tone: "dim" });
    beforeImage?.set({ src: blank });
    afterImage?.set({ src: blank });
  } else {
    const now = last ? `changed: "${last.words}"${v.changes.length > 1 ? ` (${v.changes.length} changes)` : ""}` : "as it is; say how its shape should change";
    const can = v.fit.ok ? `Make it puts it on V (about ${tripoCredits} Tripo credits).` : `It can be changed in pictures, but not made yet: ${v.fit.why}.`;
    shapeText.set({ text: `${current.item.name ?? current.item.id}, ${now}. ${can}${canShow ? "" : ` Pictures: ${last?.sheet ?? v.sheet}`}`, tone: v.fit.ok ? "normal" : "dim" });
    // A path set again shows the file as it is now (REDnode serves it by its time and size).
    beforeImage?.set({ src: shown(v.sheet) });
    afterImage?.set({ src: shown(last?.sheet ?? v.sheet) });
  }
  // The pictures come and go with the main view made again; typed words stay.
  const has = !!v && !!current && canShow;
  if (has !== pictures) {
    pictures = has;
    openMain();
  }
  shapeButtons();
}

/** The picked item drawn from four sides, in its look as V wears it: the start of a reshape. */
async function startReshape(): Promise<void> {
  const look = current;
  if (busy || !look) return;
  const t = Date.now();
  setBusy(true);
  try {
    step("Drawing it from four sides...", "a few seconds");
    shape = await reshapeViews(await getBridge(), await getLibrary(), dir, look.meshes, { archive: archiveDir, raw: rawDir }, reshapeWork(look), { log: (l) => say(`  ${l}`) });
    say(`Reshape ${look.item.name ?? look.item.id}: drawn in ${seconds(t)}: ${shape.sheet}`);
    status.set({ text: shape.fit.ok ? "Say how its shape should change, and press Change." : `This one can be changed in pictures, not made yet: ${shape.fit.why}.`, tone: "normal" });
  } catch (e) {
    failed("Drawing it", e);
  } finally {
    setBusy(false);
    showShape();
  }
}

/** The pictures changed by words with GPT Image, building on the last change. */
async function changeShape(): Promise<void> {
  const look = current, v = shape, want = shapeWords.trim();
  if (busy || !look || !v) return;
  if (!want) return void status.set({ text: "Say how its shape should change first.", tone: "danger" });
  const t = Date.now();
  setBusy(true);
  try {
    const key = await imageKey("openai", "To change the pictures of your clothing with GPT Image, with your own key and credits");
    if (!key) return void status.set({ text: "Reshape's pictures need your OpenAI key: nothing was changed.", tone: "danger" });
    step(`GPT Image is changing the pictures: "${want}"...`, "about half a minute");
    const c = await reshapeChange(await getBridge(), v, want, { key, what: look.item.name ?? "garment", service: "openai", log: (l) => say(`  ${l}`) });
    say(`Changed in ${seconds(t)}: ${c.sheet}`);
    status.set({ text: v.fit.ok ? "Look at the pictures: change again, Back, or Make it." : "Look at the pictures: change again or Back.", tone: "accent" });
  } catch (e) {
    failed("Changing the pictures", e);
  } finally {
    setBusy(false);
    showShape();
  }
}

/**
 * Takes the last change away. When it is the one Make it put on V, V's piece goes back as it was before
 * that Make it too (owner, 2026-11-27: Back after Make it left the made cap on V), so a made shape the
 * player does not like is one press away from gone; an earlier Make it stays on V until its own Back.
 */
async function backShape(): Promise<void> {
  const look = current, v = shape, last = shape?.changes.at(-1);
  if (busy || !look || !v || !last) return;
  confirmMake = false;
  const s = readState();
  const stack = s.made[look.item.id] ?? [];
  const top = stack.at(-1);
  if (!top || !sameFile(top.sheet, last.sheet)) {
    reshapeBack(v);
    const onV = s.restyles[look.item.id]?.words.includes(`reshaped: ${last.words}`);
    say(`Back: "${last.words}" taken away from the pictures${onV ? "; the shape made from it stays on V, since a restyle built on it: Restore takes it away" : ""}`);
    showShape();
    return;
  }
  const t = Date.now();
  setBusy(true);
  try {
    step(`Taking "${last.words}" off V...`);
    const b = await getBridge();
    for (const f of top.written) {
      const out = path.join(archiveDir, f);
      if (top.copied.some((x) => sameFile(x, f))) {
        fs.copyFileSync(path.join(top.saved, f), out);
        // A game mesh Restore had copied in comes back as one: it goes at the next restyle again.
        if (!top.had?.files.some((x) => sameFile(x, f)) && !s.originals.some((x) => sameFile(x, f))) s.originals.push(f);
      } else if (/\.mesh$/i.test(f)) {
        // The game's own mesh in its place, as Restore does: REDswap keeps a left-out file's last copy.
        fs.mkdirSync(path.dirname(out), { recursive: true });
        await b.extract(f, out);
        if (!s.originals.some((x) => sameFile(x, f))) s.originals.push(f);
      } else {
        removeFile(f);
      }
    }
    if (top.had) s.restyles[look.item.id] = top.had;
    else delete s.restyles[look.item.id];
    stack.pop();
    fs.rmSync(top.saved, { recursive: true, force: true });
    if (!stack.length) delete s.made[look.item.id];
    writeState(s);
    reshapeBack(v);
    say(`Back: "${last.words}" taken away, and off V: ${top.written.length} file(s) as they were before Make it`);
    step("Packing and swapping it in...", "a second or two");
    await packAndSwap(look.item.id);
    status.set({ text: `"${last.words}" taken off V in ${seconds(t)}.`, tone: "accent" });
    labelSlots();
    if (pickedSlot !== undefined) await pick(pickedSlot, true);
  } catch (e) {
    failed("Taking it off V", e);
  } finally {
    setBusy(false);
    showShape();
  }
}

/**
 * The latest change made 3D by Tripo, fitted on V and swapped in. Asked twice, since it spends the
 * player's Tripo credits; recorded as a restyle, so Restore takes it away.
 */
async function makeShape(): Promise<void> {
  const look = current, v = shape, change = shape?.changes.at(-1);
  if (busy || !look || !v || !change || !v.fit.ok) return;
  if (!confirmMake) {
    confirmMake = true;
    shapeButtons();
    status.set({ text: `Make it spends about ${tripoCredits} of your Tripo credits and takes about 4 minutes: press it again to go ahead.`, tone: "dim" });
    setTimeout(() => {
      confirmMake = false;
      shapeButtons();
    }, 10_000);
    return;
  }
  confirmMake = false;
  const t = Date.now();
  setBusy(true);
  try {
    const key = (await secrets.shared("tripo")) ?? (await secrets.askShared("tripo", { reason: "To make a 3D model of your changed clothing with Tripo, with your own key and credits" }));
    if (!key) return void status.set({ text: "Make it needs your Tripo key: nothing was made.", tone: "danger" });
    const tripo = new Tripo(key, { log: (l) => say(`  ${l}`) });
    step("Sending the pictures to Tripo...", "about 4 minutes in all");
    const made = await reshapeModel(tripo, v, change, {
      log: (l) => say(`  ${l}`),
      progress: (task, p) => step(`Tripo is ${task === "model" ? "making the model" : "bringing it to the game's size"}: ${Math.round(p)}%...`, "about 2 minutes", Math.round(p)),
    });
    step("Fitting it on V...", "about 10 s");
    const s = readState();
    const had = s.restyles[look.item.id];
    // Copies of what the fit may write over (the item's files and its meshes), so Back can put them back.
    const saved = path.join(reshapeWork(look), `before-make-${Date.now()}`);
    const copied: string[] = [];
    for (const f of [...(had?.files ?? []), ...v.meshes.map((m) => m.mesh)]) {
      const from = path.join(archiveDir, f);
      if (copied.some((x) => sameFile(x, f)) || !fs.existsSync(from)) continue;
      fs.mkdirSync(path.dirname(path.join(saved, f)), { recursive: true });
      fs.copyFileSync(from, path.join(saved, f));
      copied.push(f);
    }
    const r = await reshapeFit(await getBridge(), v, change, made, { archive: archiveDir, raw: rawDir }, { folder: `edgemat\\reshape\\${materialSlug(change.words)}`, log: (l) => say(`  ${l}`) });
    for (const n of r.notes) say(`  ${n}`);
    say(`Made in ${seconds(t)} (${made.credits} Tripo credits): ${r.written.length} file(s)`);
    const files = [...(had?.files ?? [])];
    for (const f of r.written) if (!files.some((x) => sameFile(x, f))) files.push(f);
    s.restyles[look.item.id] = { name: look.item.name, words: [...(had?.words ?? []), `reshaped: ${change.words}`], files, when: new Date().toISOString() };
    (s.made[look.item.id] ??= []).push({ sheet: change.sheet, had: had ?? null, written: r.written, copied, saved });
    const kept = Object.values(s.restyles).flatMap((x) => x.files);
    for (const f of s.originals) if (!kept.some((x) => sameFile(x, f))) removeFile(f);
    s.originals = [];
    writeState(s);
    step("Packing and swapping it in...", "a second or two");
    await packAndSwap(look.item.id);
    status.set({ text: `Made and put on V in ${seconds(t)}. Back takes this change off V again; Restore takes every change away.`, tone: "accent" });
    labelSlots();
    if (pickedSlot !== undefined) await pick(pickedSlot, true);
  } catch (e) {
    failed("Making it", e);
  } finally {
    setBusy(false);
    showShape();
  }
}

// ---------- keys ----------

/** The keys the app's features use, kept by REDnode for every EDGE tool. */
const KeyLines = (): { service: string; what: string; where: string }[] => [
  { service: "openai", what: "OpenAI: GPT Image makes patterns and Reshape's pictures", where: "platform.openai.com > API keys. A few US cents a pattern, a few tens of cents a picture" },
  { service: "tripo", what: "Tripo: makes Reshape's 3D models", where: "Tripo's developer console > API Keys. About 60 credits (US$0.60) a model" },
  ...(patternService === "gemini" ? [{ service: "gemini", what: "Google Gemini: makes patterns (your choice)", where: "aistudio.google.com > Get API key. A few US cents a pattern" }] : []),
];

/** Each key's state: whether this app has it (set, and allowed). A key saved but not yet allowed reads as missing. */
const keyReady = async () => {
  const lines = KeyLines();
  return { lines, ready: await Promise.all(lines.map(async (l) => !!(await secrets.shared(l.service).catch(() => null)))) };
};

/**
 * The keys view, in the main window (owner, 2026-11-02: the first view while a key is missing, so it is
 * not overlooked). Each key Ready or Needed, with Set, which opens REDnode's own Key request window (the
 * key is typed there, never in this app). When every key is Ready it goes on to the main view by itself;
 * Continue goes on without the missing ones (their features say so when pressed).
 */
async function openKeys(): Promise<void> {
  const { lines, ready } = await keyReady();
  const goOn = ui.button(ready.every(Boolean) ? "Continue" : "Continue without them", () => openMain(true), { variant: ready.every(Boolean) ? "primary" : "ghost" });
  const rows = lines.flatMap((l, i) => {
    const state = ui.text(ready[i] ? "Ready" : "Needed", { tone: ready[i] ? "accent" : "danger" });
    const set: UiNode<ButtonProps> = ui.button(ready[i] ? "Set" : "Set...", async () => {
      const key = await secrets.askShared(l.service, { reason: l.what });
      ready[i] = !!key;
      state.set(key ? { text: "Ready", tone: "accent" } : { text: "Needed", tone: "danger" });
      set.set({ disabled: !!key });
      if (ready.every(Boolean)) {
        say("Keys: every key is ready");
        openMain(true);
      } else goOn.set({ label: "Continue without them" });
    }, { variant: ready[i] ? "ghost" : "primary", disabled: ready[i] });
    return [ui.heading(l.what), ui.text(l.where, { tone: "dim" }), ui.row(state, set)];
  });
  show("keys", [
    ui.text("Wardrobe Designer uses AI services on your own accounts and credits. REDnode keeps the keys for every EDGE tool: Set opens REDnode's window, where you type the key. Wardrobe Designer never sees you type it.", { tone: "dim" }),
    ...rows,
    ui.text("REDagent plans every restyle with your Anthropic key, set in REDagent. Only restyling colors and fabrics? Then you need no key here.", { tone: "dim" }),
    goOn,
  ]);
}

// ---------- start ----------

// The first view: the keys while one is missing, else the main view. Keys reopens them any time.
void keyReady()
  .then(({ ready }) => (ready.every(Boolean) ? openMain(true) : openKeys()))
  .catch((e) => {
    console.log(`Keys: ${message(e)}`);
    openMain(true);
  });

let started = false;
game.onState((s) => {
  if (s.world && !started) {
    started = true;
    void readWornSoon();
  }
  if (!s.world) started = false;
});
void game.state().then((s) => {
  if (s.world && !started) {
    started = true;
    void readWornSoon();
  }
});
