export type Input = { path: string } | { buffer: Uint8Array } | { arrayBuffer: ArrayBuffer };

export interface Image {
  contentType: string;
  altText?: string;
  read(): Promise<Buffer>;
  read(encoding: string): Promise<string>;
  readAsBase64String(): Promise<string>;
  readAsArrayBuffer(): Promise<ArrayBuffer>;
  readAsBuffer(): Promise<Buffer>;
}

export type ImageConverter = (image: Image) => Promise<string | []>;

export interface Conversion<T> extends Promise<T> {
  done(onValue?: (value: T) => void, onError?: (error: unknown) => void): void;
}

export interface Options {
  styleMap?: string | string[];
  includeDefaultStyleMap?: boolean;
  includeEmbeddedStyleMap?: boolean;
  ignoreEmptyParagraphs?: boolean;
  idPrefix?: string;
  externalFileAccess?: boolean;
  convertImage?: ImageConverter;
}

export interface Message { type: "warning" | "error"; message: string; error?: unknown }

export interface Result { value: string; messages: Message[] }

export function convertToHtml(input: Input, options?: Options | null): Conversion<Result>;
export function convertToMarkdown(input: Input, options?: Pick<Options, "styleMap" | "includeDefaultStyleMap" | "includeEmbeddedStyleMap"> | null): Conversion<Result>;
export function extractRawText(input: Input): Conversion<Result>;
export function readEmbeddedStyleMap(input: Input): Conversion<string | null>;
export const images: {
  imgElement(convert: (image: Image) => Promise<Record<string, string>>): ImageConverter;
  inline(convert: (image: Image) => Promise<Record<string, string>>): ImageConverter;
  dataUri: ImageConverter;
};
