import { parse } from "@babel/parser";
import { walk } from "estree-walker";
import MagicString from "magic-string";
import path from "node:path";
import { Plugin } from "vite";

const VALID_EXTENSIONS = new Set([".jsx", ".tsx"]);

export default function componentTagger(): Plugin {
    return {
        name: "vite-plugin-component-tagger",
        apply: () => true,
        enforce: "pre",

        async transform(code: string, id: string) {
            try {
                if (
                    !VALID_EXTENSIONS.has(path.extname(id)) ||
                    id.includes("node_modules")
                )
                
                return null;
                
                const ast = parse(code, {
                    sourceType: "module",
                    plugins: ["jsx", "typescript"],
                });

                const ms = new MagicString(code);
                const fileRelative = path.relative(process.cwd(), id);

                walk(ast as any, {
                    enter(node: any) {
                        try {
                            if (node.type !== "JSXOpeningElement") return;

                            if (node.name?.type !== "JSXIdentifier") return;
                            const tagName = node.name.name as string;
                            if (!tagName) return;

                            const skipElements = new Set([
                                "html",
                                "head",
                                "body",
                                "script",
                                "style",
                                "meta",
                                "link",
                                "title",
                            ]);
                            if (skipElements.has(tagName.toLowerCase())) return;

                            const alreadyTagged = node.attributes?.some(
                                (attr: any) =>
                                    attr.type === "JSXAttribute" &&
                                    attr.name?.name === "data-component-id",
                            );
                            if (alreadyTagged) return;

                            const loc = node.loc?.start;
                            if (!loc) return;
                            const componentId = `${fileRelative}:${loc.line}:${loc.column}`;

                            if (node.name.end != null) {
                                ms.appendLeft(
                                    node.name.end,
                                    `data-component-id="${componentId}" data-component-name="${tagName}"`,
                                );
                            }
                        } catch (error) {
                            console.warn(
                                `[component-tagger] Warning: Failed to process JSX node in ${id}:`,
                                error,
                            );
                        }
                    },
                });

                if (ms.toString() === code) return null;

                return {
                    code: ms.toString(),
                    map: ms.generateMap({ hires: true }),
                };
            } catch (error) {
                console.warn(
                    `[component-tagger] Warning: Failed to transform ${id}:`,
                    error,
                );
                return null;
            }
        },
    };
}