import {
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  type CodeBlockEditorDescriptor,
  CodeMirrorEditor,
  CodeToggle,
  CreateLink,
  type DirectiveDescriptor,
  DiffSourceToggleWrapper,
  GenericJsxEditor,
  InsertCodeBlock,
  InsertImage,
  InsertTable,
  InsertThematicBreak,
  ListsToggle,
  MDXEditor,
  type MDXEditorProps,
  NestedLexicalEditor,
  Separator,
  UndoRedo,
  codeBlockPlugin,
  codeMirrorPlugin,
  diffSourcePlugin,
  directivesPlugin,
  headingsPlugin,
  imagePlugin,
  insertDirective$,
  jsxPlugin,
  linkDialogPlugin,
  linkPlugin,
  listsPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  tablePlugin,
  thematicBreakPlugin,
  toolbarPlugin,
  usePublisher,
} from "@mdxeditor/editor";
import "@mdxeditor/editor/style.css";
import type { Link, Paragraph, PhrasingContent } from "mdast";
import type { ContainerDirective } from "mdast-util-directive";
import { defaultHandlers } from "mdast-util-to-markdown";
import { useRef } from "react";

const CODE_LANGUAGES = {
  plaintext: "plaintext",
  bash: "bash",
  js: "js",
  jsx: "jsx",
  ts: "ts",
  tsx: "tsx",
  css: "css",
  html: "html",
  json: "json",
  diff: "diff",
};

const anyCodeBlock: CodeBlockEditorDescriptor = {
  priority: -10,
  match: () => true,
  Editor: CodeMirrorEditor,
};

// remarkMessageは最初の段落だけを表示するので、編集も1段落に限る
const messageDescriptor: DirectiveDescriptor<ContainerDirective> = {
  name: "message",
  type: "containerDirective",
  attributes: [],
  hasChildren: true,
  testNode: (node) =>
    node.type === "containerDirective" && node.name === "message",
  Editor: () => (
    <aside className="editor-message">
      <NestedLexicalEditor<ContainerDirective>
        getContent={({ children: [first] }) =>
          first?.type === "paragraph" ? first.children : []
        }
        getUpdatedMdastNode={(node, children) => {
          const paragraph: Paragraph = {
            type: "paragraph",
            children: children as PhrasingContent[],
          };
          return { ...node, children: [paragraph, ...node.children.slice(1)] };
        }}
      />
    </aside>
  ),
};

function InsertMessage() {
  const insertDirective = usePublisher(insertDirective$);
  return (
    <button
      type="button"
      className="editor-toolbar-button"
      onClick={() =>
        insertDirective({ type: "containerDirective", name: "message" })
      }
    >
      メッセージ
    </button>
  );
}

const Toolbar = () => (
  <DiffSourceToggleWrapper>
    <UndoRedo />
    <Separator />
    <BlockTypeSelect />
    <BoldItalicUnderlineToggles options={["Bold", "Italic"]} />
    <CodeToggle />
    <ListsToggle options={["bullet", "number"]} />
    <Separator />
    <CreateLink />
    <InsertImage />
    <InsertCodeBlock />
    <InsertTable />
    <InsertThematicBreak />
    <InsertMessage />
  </DiffSourceToggleWrapper>
);

type LinkHandler = NonNullable<
  NonNullable<MDXEditorProps["toMarkdownOptions"]>["handlers"]
>["link"];

// 1行だけのURLはremarkEmbedが埋め込みにするので、[url](url)にせずそのまま書き出す
const writeLink: LinkHandler = (node: Link, parent, state, info) => {
  const [child] = node.children;
  const isBareUrl =
    node.children.length === 1 &&
    child.type === "text" &&
    child.value === node.url;
  return isBareUrl && info.before === "\n" && info.after === "\n"
    ? node.url
    : defaultHandlers.link(node, parent, state, info);
};

type Props = {
  initialBody: string;
  onChange: (body: string) => void;
  onError: (message: string) => void;
  uploadImage: (file: File) => Promise<string>;
};

export function BodyEditor({
  initialBody,
  onChange,
  onError,
  uploadImage,
}: Props) {
  // 開いた直後にもURLの自動リンク化などで変更が届くので、触られるまでは編集とみなさない
  const touched = useRef(false);
  const touch = () => {
    touched.current = true;
  };

  return (
    <div
      onFocusCapture={touch}
      onPointerDownCapture={touch}
      onDropCapture={touch}
    >
      <MDXEditor
        markdown={initialBody}
        onChange={(markdown, isInitialNormalize) => {
          if (touched.current && !isInitialNormalize) onChange(markdown);
        }}
        onError={({ error }) => onError(error)}
        placeholder="本文を書く。画像は貼り付けかドラッグで入ります"
        contentEditableClassName="prose prose-lg max-w-full"
        toMarkdownOptions={{
          bullet: "-",
          rule: "-",
          handlers: { link: writeLink },
        }}
        plugins={[
          toolbarPlugin({ toolbarContents: Toolbar }),
          headingsPlugin(),
          listsPlugin(),
          quotePlugin(),
          thematicBreakPlugin(),
          linkPlugin(),
          linkDialogPlugin(),
          tablePlugin(),
          imagePlugin({
            imageUploadHandler: uploadImage,
            imagePreviewHandler: async (src) =>
              src.replace(/^(\.\.\/)+assets\//, "/src/assets/"),
          }),
          codeBlockPlugin({
            defaultCodeBlockLanguage: "tsx",
            codeBlockEditorDescriptors: [anyCodeBlock],
          }),
          codeMirrorPlugin({ codeBlockLanguages: CODE_LANGUAGES }),
          directivesPlugin({
            directiveDescriptors: [messageDescriptor],
            escapeUnknownTextDirectives: true,
          }),
          jsxPlugin({
            jsxComponentDescriptors: [
              {
                name: "*",
                kind: "flow",
                props: [],
                hasChildren: true,
                Editor: GenericJsxEditor,
              },
            ],
          }),
          diffSourcePlugin({ diffMarkdown: initialBody }),
          markdownShortcutPlugin(),
        ]}
      />
    </div>
  );
}
