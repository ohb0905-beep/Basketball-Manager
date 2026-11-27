import { resolve } from 'node:path';
import { Document, NodeIO, getBounds, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

export const ARENA_GLB = resolve(__dirname, '../../public/assets/chase_center.glb');

const cache = new Map<string, Promise<Document>>();

export async function loadGlb(path: string = ARENA_GLB): Promise<Document> {
  if (!cache.has(path)) {
    cache.set(
      path,
      (async () => {
        await MeshoptDecoder.ready;
        const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
        return io.read(path);
      })(),
    );
  }
  return cache.get(path)!;
}

export function findNode(doc: Document, name: string): Node {
  const node = doc.getRoot().listNodes().find((n) => n.getName() === name);
  if (!node) throw new Error(`node ${name} not found`);
  return node;
}

export function nodesMatching(doc: Document, pattern: RegExp): Node[] {
  return doc.getRoot().listNodes().filter((n) => pattern.test(n.getName()));
}

export function nodeWorldBounds(doc: Document, name: string): { min: number[]; max: number[] } {
  return getBounds(findNode(doc, name));
}

export function boundsOf(node: Node): { min: number[]; max: number[] } {
  return getBounds(node);
}
