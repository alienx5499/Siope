// Generates the typed @solana/kit client for the Siope program from the Anchor IDL.
import { createFromRoot } from "codama";
import { rootNodeFromAnchor, type AnchorIdl } from "@codama/nodes-from-anchor";
import { renderVisitor } from "@codama/renderers-js";

const idl = (await Bun.file("target/idl/siope.json").json()) as AnchorIdl;
const codama = createFromRoot(rootNodeFromAnchor(idl));
await codama.accept(renderVisitor("packages/client", { deleteFolderBeforeRendering: true, syncPackageJson: false, formatCode: false }));
console.log("client written to packages/client/src/generated");
