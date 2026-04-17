import { Annotation } from '@langchain/langgraph';
import { KnowledgeEntry } from '../../database/schema';

export const GraphAnnotation = Annotation.Root({
  orgId: Annotation<string>(),
  question: Annotation<string>(),
  entries: Annotation<KnowledgeEntry[]>({
    value: (_prev, next) => next,
    default: () => [],
  }),
  responseType: Annotation<'answered' | 'restricted' | 'insufficient' | undefined>({
    value: (_prev, next) => next,
    default: () => undefined,
  }),
  answer: Annotation<string | undefined>({
    value: (_prev, next) => next,
    default: () => undefined,
  }),
});

export type GraphState = typeof GraphAnnotation.State;
