// Larger images of game textures, made on demand for the surface page and cached beside the library:
// REDbridge decodes the texture to PNG, writeThumbnail scales it. Nothing here ships with EDGEmat.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import type { BridgeClient } from "./bridgeClient";
import { once, putInPlace, tempBeside } from "./inFlight";
import { fitImage, writeThumbnail, type ThumbnailContrast, type ThumbnailSource } from "./thumbnail";

const ImagesFolder = "images";

export function imageFile(dir: string, name: string): string {
  return path.join(dir, ImagesFolder, name);
}

/**
 * An image of a game texture, `size` pixels square, in the cache's images folder. Returns its file
 * name, or undefined when the texture is flat (one tone, nothing to show). Cached, flat results too.
 */
export async function textureImage(bridge: BridgeClient, dir: string, texture: string, size: number, source: ThumbnailSource, contrast: ThumbnailContrast = "full"): Promise<string | undefined> {
  const name = crypto.createHash("sha1").update(`${source}:${size}:${contrast}:${texture}`).digest("hex").slice(0, 20) + ".png";
  const out = imageFile(dir, name);
  if (fs.existsSync(out)) return name;
  if (fs.existsSync(out + ".flat")) return undefined;
  return once(out, async () => {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const png = tempBeside(out, ".png"), made = tempBeside(out);
    try {
      await bridge.toPng(texture, png);
      if (writeThumbnail(png, made, size, source, contrast)) {
        putInPlace(made, out);
        return name;
      }
      fs.writeFileSync(out + ".flat", "");
      return undefined;
    } finally {
      fs.rmSync(png, { force: true });
    }
  });
}

/** Where wholeTexture caches a texture, whether it is there yet or not. */
export function wholeTextureFile(dir: string, texture: { gamePath: string } | { file: string }, maxSide = 1024): string {
  const id = "file" in texture ? `${texture.file}:${fs.statSync(texture.file).mtimeMs}` : texture.gamePath;
  return imageFile(dir, crypto.createHash("sha1").update(`whole:${maxSide}:${id}`).digest("hex").slice(0, 20) + ".png");
}

/**
 * A texture as it is, for showing on a mesh: whole, not cropped, at most `maxSide` pixels on its longer
 * side. From the game, or from a file on disk (a project's copy). Returns the image's full path; cached.
 * Asked for twice at once, it is made once.
 */
export async function wholeTexture(bridge: BridgeClient, dir: string, texture: { gamePath: string } | { file: string }, maxSide = 1024): Promise<string> {
  const out = wholeTextureFile(dir, texture, maxSide);
  if (fs.existsSync(out)) return out;
  return once(out, async () => {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const png = tempBeside(out, ".png"), made = tempBeside(out);
    try {
      if ("file" in texture) await bridge.fileToPng(texture.file, png);
      else await bridge.toPng(texture.gamePath, png);
      fitImage(png, made, maxSide);
      putInPlace(made, out);
      return out;
    } finally {
      fs.rmSync(png, { force: true });
    }
  });
}
