// EDGEmat's core: everything that is not UI. No VS Code imports, so the MCP server and the smoke test
// bundle it as they are.

export { BridgeClient, type BridgeOptions } from "./bridgeClient";
export { answerFree, IdleMs } from "./bridgeRest";
export { findGames, isGameFolder } from "./gameFinder";
export { BridgeExeName, defaultCacheDir, resolveBridge, resolveGame, vscodeUserSettings, type BridgeChoice, type GameChoice, type OtherTools, type SettingsReader } from "./config";
export {
  addOwnTemplate, dropOwnTemplate, buildLibrary, byCategory, findTemplate, gameKey, isCurrent, isOwnTemplate, jsonValue, libraryFile, loadLibrary, parseTemplate, searchMicroblends, searchTemplates, templatesByPath, templatesFrom, thumbnailFile,
  LibraryVersion, PresetKinds, type Library, type Microblend, type Progress, type Template,
} from "./library";
export { colorDistance, fromLab, isBright, parseColor, plainColorName, swatchHex, toLab, toLch, type Lab, type Rgb } from "./colors";
export {
  describeSurface, findSurface, flatTextureValue, nearestColors, presetOnScreen, setSurfaceMean, shownColor, surfaceMeanOf, plainBumps, plainContrast, plainMetal, plainRoughness,
  type ColorInfo, type PresetInfo, type SurfaceInfo, type TextureInfo,
} from "./surface";
export { imageFile, textureImage, wholeTexture } from "./images";
export { readSetupWords, setupWordsFile, writeSetupWords, type SetupWords } from "./setupWords";
export { describeSetup, layerDefault, parseSetup, LayerFields, PathFields, type LayerInfo, type Setup, type SetupInfo, type SetupLayer } from "./setup";
export {
  applyLayerEdit, patchFromWords, presetNames, sameSetup, setupToJson, templateOf, DefaultMicroblend, PresetWhat, type EditResult, type LayerPatch, type LayerWords,
} from "./edit";
export { asGamePath, isGameFile, meshesToPoint, meshesUsing, meshUses, newPathFor, onDisk, projectArchive, projectAt, saveToProject, suffixFor, type MeshSearch, type MeshUse, type Project, type SaveRequest, type SaveResult } from "./project";
export { blockSide, compositeSetup, coverage, CutSoftness, loadMaskSet, microblendCover, smoothBlocks, maskSetsBeside, rankMaskSets, MaskSize, PickSize, type Composite, type MaskSet, type MaskSource } from "./masks";
export { loadMicroblends, readMicroblend, type MicroblendMask } from "./microblend";
export { bakeColor, bakeNormal, bakeShine, bakeSide, BakeSize, type BakeSide, isFlatNormal, loadSurfaceTextures } from "./bake";
export { filterMatches, filterWords } from "./filter";
export { projectMaterialFiles, ProjectFileKinds, type ProjectFile, type ProjectFileKind } from "./projectFiles";
export { gamePathInProject, inOwnArchive, newestEdit, openSetup, readSetup, withSetup, type OpenedSetup, type SetupSource } from "./openSetup";
export { addLook, changedLooks, hidePart, HiddenMaterial, ownMaterial, readLooks, removeLook, renameLook, setLookMaterial, undoable, type LookInfo, type LookChange, type LookPart, type LookResult, type MeshLooks, type MeshMaterial, type PartOfLook, type Submesh } from "./looks";
export { composeMaterial, coverageShare, coveredShare, maskForShare, type ComposeLayer, type ComposeRequest, type ComposeResult, type ComposedLayer } from "./compose";
export { addSurfaceColor, bringSurface, CloseColor, colorOrNew, isOwnSurfacePath, mergeOwnSurface, ownSurfaceFiles, ownSurfacePath, ownTextureFile, presetFor, readOwnTemplates, SameColor, type NewColorResult } from "./newColor";
export { addToInventory, IrisSizeAdd, isEye, isEyeShadow, isFilePath, isHair, isIrisGradient, isSkin, itemMaterials, itemsWearing, loadItems, meshMaterials, namedMaterials, searchItems, type HairStop, type ItemEntry, type ItemLook, type ItemMaterials, type MaterialUse, type MeshLook, type WornBy } from "./find";
export { Desk, deskLabel, meshChanged, deskProjectName, type DeskConflict, type DeskEntry, type DeskResult } from "./desk";
export { bakeDecal, bakeHair, strandPosition, hairTuning, setHairTuning, cutoutMap, eyeShadowAlpha, hairGradientAt, irisColor, skinTone, glowColor, glowIntensity, renderMaterials, viewerGlow, ViewerGlowMost, viewerNormal, zoomIris, type RenderedMaterial, type RenderOptions, type RenderRequest } from "./render";
export { liveMaterial, liveUniforms, LiveVersion, type LiveMaterial } from "./live";
export { blendNormals, makeSeamless, normalMap, readPng, repeat, resize, roughnessMap, seamScore, squareCrop, tilesAlready, tiling, writePng, type Image } from "./maps";
export { editImage, errorText, generateImage, generateTexture, listModels, texturePrompt, ImageServiceError, Services, type CallOptions, type DetailSize, type GeneratedImage, type ImageModel, type ImageSize, type ImageUsage, type Quality, type ServiceId, type ServiceInfo } from "./imageServices";
export { freeMaterialName, imageAsPng, makeMaterial, materialNamed, materialSlug, type MadeBy, type MaterialResult, type MaterialTarget, type NewMaterial, type Shine } from "./material";
export { AsPicture, isMadeSurface, MadeSurfaces, madeSurfaces, surfaceJson, writeSurface, type NewSurface, type NewSurfaceResult } from "./newSurface";
export { applyMaterial, texturedMaterialJson, uvTestPattern, writeTexture, writeTexturedMaterial, MetalBase, TextureTemplates, WhiteTexture, type TexturedMaterial, type TextureKind } from "./apply";
export { glowDim, glowEV, materialsFromModel, GlowEV, type FromModelMaterial, type FromModelRequest, type FromModelResult, type ModelGlow, type ModelMaterialFiles, type TextureSlot } from "./fromModel";
export { checkKey, envKey, KeyEnv, type KeyService } from "./keys";
export { installedRedcodeDirs, KeyCaller, KeysBridge, keysBridgeExe, KeysTooOld, McpKeyCaller, type KeyInfo, type KeyRead } from "./keyStore";
export { bridgeOver, type BridgeCall } from "./kernelBridge";
export { accessor, bbox, imageOf, primitives, readGlb, worldMatrices, writeGlb, type Box, type Glb, type GlbPart } from "./glb";
export { Tripo, type TripoTask } from "./tripo";
export {
  axis, loadReshape, reshapeAddPicture, reshapeBack, reshapeChange, reshapeFit, reshapeModel, reshapePrompt, reshapeViews, ReshapeDefaults,
  type ReshapeChange, type ReshapeFit, type ReshapeMesh, type ReshapeModel, type ReshapeViews, type ViewName,
} from "./reshape";
export {
  AnyMask, backToGame, backToModel, deskPartFolder, dropPartFiles, gameMaterials, layeredEntryName, layeredFileName, layeredMaterialJson, layerPart, materialOf, loadGameMaterials, materialFit, MostLayers, partFolder, partFit, partsOf, partUsed, propRecord, searchGameMaterials, useGameMaterial, useSurface, SurfaceRepeat,
  type GameMaterial, type GameMaterialList, type LayerPartRequest, type LayerPartResult, type MaterialFit, type Part, type PartLayer, type PartResult, type PartWear, type PropRecord, type SurfaceChoice,
} from "./parts";
export { atlasFrame, decalMaterialJson, isMeshDecalShader, materialChain, MeshDecal, meshDecal, meshDecalFor, MeshDecalShaders, texturesOf, textureSize, type MeshDecalRequest, type MeshDecalResult } from "./decal";
export { CubeArchive, packCube, packMesh, surfaceSetup, type CubeRequest, type MeshRequest, type Preview } from "./cube";
export { regionPatch, SmallestPatch, type Patch } from "./patch";
export { buildFromPicture, type BuildRequest, type BuildResult, type BuiltLayer, type RegionChoice, type RegionDifference } from "./buildPicture";
export { loadSurfaceMeans, lookDistance, LookVersion, matchPicture, shownPreset, surfacesFor, type DetailLook, type GivenRegion, type MatchCandidate, type MatchColor, type MatchRegion, type MatchRequest, type MatchResult, type RegionBumps } from "./match";
export { applyPatterns, applyRecipe, describeLook, RestyleBrief, type Look, type LookLayer, type LookMaterial, type PatternImage, type PatternPlan, type PatternResult, type Recipe, type RestyleResult } from "./restyle";
