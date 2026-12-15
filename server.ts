import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY가 설정되어 있지 않습니다. Settings > Secrets에서 API 키를 확인해 주세요.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err ? String((err as { name?: unknown }).name) : '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    msg.includes('TimeoutError') ||
    msg.includes('aborted')
  );
}

function isQuotaError(msg: string): boolean {
  return msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429');
}

function isDailyQuotaExhausted(msg: string): boolean {
  return isQuotaError(msg) && (msg.includes('PerDay') || msg.includes('per day') || msg.includes('FreeTier'));
}

async function callModelForJson<T>(
  ai: GoogleGenAI,
  model: string,
  thinkingLevel: ThinkingLevel,
  prompt: string,
  systemInstruction: string,
  schema: object,
  timeoutMs: number
): Promise<T> {
  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: schema,
      thinkingConfig: {
        thinkingLevel,
      },
      abortSignal: AbortSignal.timeout(timeoutMs),
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('모델이 빈 응답을 반환했습니다.');
  }
  return JSON.parse(rawText) as T;
}

async function generateJsonWithRetry<T>(prompt: string, systemInstruction: string, schema: object): Promise<T> {
  const ai = getAiClient();
  let lastError: unknown;
  let hadTimeout = false;

  for (let attempt = 0; attempt < 2; attempt++) {
    const timeoutMs = hadTimeout ? 15000 : 22000;
    try {
      return await callModelForJson<T>(
        ai,
        PRIMARY_MODEL,
        ThinkingLevel.LOW,
        prompt,
        systemInstruction,
        schema,
        timeoutMs
      );
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const timedOut = isTimeoutError(err);
      if (timedOut) {
        hadTimeout = true;
      }

      // If daily quota is exhausted on primary model, stop retrying primary immediately and try fallback model
      if (isDailyQuotaExhausted(msg)) {
        break;
      }

      const isTransient =
        timedOut ||
        isQuotaError(msg) ||
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('fetch failed') ||
        msg.includes('ECONNRESET');

      if (!isTransient || attempt === 1) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  const primaryMsg = lastError instanceof Error ? lastError.message : String(lastError);
  const shouldTryFallback =
    isTimeoutError(lastError) ||
    isQuotaError(primaryMsg) ||
    primaryMsg.includes('503') ||
    primaryMsg.includes('UNAVAILABLE');

  if (shouldTryFallback) {
    try {
      return await callModelForJson<T>(
        ai,
        FALLBACK_MODEL,
        ThinkingLevel.MINIMAL,
        prompt,
        systemInstruction,
        schema,
        20000
      );
    } catch (fallbackErr) {
      lastError = fallbackErr;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Gemini API 요청 중 오류가 발생했습니다.');
}

function sendApiError(res: Response, error: unknown): void {
  const rawMessage = error instanceof Error ? error.message : '';
  const timedOut = isTimeoutError(error);

  let status = 500;
  let friendlyMessage = 'AI 요청 처리 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';

  if (rawMessage.includes('GEMINI_API_KEY')) {
    status = 400;
    friendlyMessage = 'GEMINI_API_KEY가 설정되어 있지 않습니다. Settings > Secrets에서 API 키를 확인해 주세요.';
  } else if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    status = 403;
    friendlyMessage = 'Gemini API 키가 유효하지 않거나 권한이 없습니다. Settings > Secrets 패널을 확인해 주세요.';
  } else if (isDailyQuotaExhausted(rawMessage)) {
    status = 429;
    friendlyMessage =
      '무료 등급 일일 AI 요청 한도를 초과했습니다. Settings > Secrets 패널에서 결제 연동 API 키를 확인하거나 잠시 후 다시 시도해 주세요.';
  } else if (isQuotaError(rawMessage)) {
    status = 429;
    friendlyMessage = 'AI 요청 한도를 잠시 초과했습니다. 잠시 후 다시 시도해 주세요.';
  } else if (rawMessage.includes('UNAVAILABLE') || rawMessage.includes('503') || rawMessage.includes('high demand')) {
    status = 503;
    friendlyMessage = '현재 AI 모델 서버가 일시적으로 혼잡합니다. 몇 초 뒤 버튼을 다시 눌러 주세요.';
  } else if (timedOut) {
    status = 504;
    friendlyMessage = '응답 대기 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.';
  }

  console.info(`[ReverseMindMap API ${status}]:`, friendlyMessage);
  res.status(status).json({ error: friendlyMessage });
}

interface IncomingWord {
  id: string;
  text: string;
  source: string;
  clusterId?: string;
}

interface IncomingCluster {
  id: string;
  title: string;
  summary: string;
  role: string;
}

interface IncomingQA {
  round: number;
  type: string;
  question: string;
  answer: string;
  extractedWords?: string[];
}

const SYSTEM_PERSONA = `당신은 '역 마인드맵(Reverse Mind Map)' 사고 정리 기계입니다.
당신의 역할은 사용자가 머릿속에서 뱉어낸 정리되지 않은 단어들과 조각난 생각들을 **가장자리(바깥쪽)에서부터 묶어 중심(가운데)의 단 한 문장으로 수렴**시키는 것입니다.

핵심 원칙:
1. 모든 출력은 자연스럽고 명료한 한국어로 작성합니다.
2. '중심 한 문장(coreSentence)'은 반드시 군더더기 없는 **단 한 문장**으로, 아이디어의 정체성(누구를 위해, 무엇을 어떻게 해결·제공하는지)이 직관적으로 드러나게 작성합니다.
3. 중간 수렴 축(clusters)은 3~5개로 유지하며, 가장자리 단어들이 안쪽으로 자연스럽게 모이는 의미의 기둥 역할을 합니다.
4. 질문은 스무고개처럼 **반드시 한 번에 한 가지 질문만** 합니다.
5. 질문의 두 가지 성격:
   - "concrete" (구체화 질문): 모호한 부분을 뾰족하게 깎아내는 질문 (실제 상황, 첫 사용자, 핵심 제약, 왜 지금 필요한지, 작동 방식 등).
   - "wild" (엉뚱한 질문): 사용자가 미처 생각지 못했던 숨은 디테일과 독창성을 끌어내는 엉뚱하고 도발적인 상상 질문 (극단적 제약, 엉뚱한 비유, 정반대 관점, 시간/공간 뒤틀기 등). 단, 엉뚱하더라도 반드시 원래 아이디어의 본질적인 디테일을 발견하게 연결되어야 합니다.
6. quickAngles는 사용자가 막막할 때 눌러서 바로 대답의 실마리를 잡을 수 있는 3개의 짧고 서로 다른 방향의 답안 힌트(각 15~30자 내외의 한국어 구절)를 제공합니다.`;

const ORGANIZE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    sessionTitle: {
      type: Type.STRING,
      description: '아이디어를 부르는 짧은 제목 (8~18자)',
    },
    coreSentence: {
      type: Type.STRING,
      description: '현재 단어들에서 수렴해낸 잠정적인 중심 한 문장 (반드시 1문장)',
    },
    clusters: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: 'c1, c2, c3 같은 짧은 영문 ID' },
          title: { type: Type.STRING, description: '2~8자의 한국어 축 이름' },
          summary: { type: Type.STRING, description: '이 축이 무엇을 모으는지 설명하는 짧은 1줄 요약' },
          role: {
            type: Type.STRING,
            description: 'target, problem, mechanism, twist, value 중 하나',
          },
        },
        required: ['id', 'title', 'summary', 'role'],
      },
    },
    wordAssignments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          wordId: { type: Type.STRING },
          clusterId: { type: Type.STRING },
        },
        required: ['wordId', 'clusterId'],
      },
    },
    firstQuestion: {
      type: Type.OBJECT,
      properties: {
        type: { type: Type.STRING, description: 'concrete 또는 wild' },
        question: { type: Type.STRING, description: '스무고개 첫 번째 단일 질문' },
        whyAsked: { type: Type.STRING, description: '이 질문을 던지는 이유 1줄' },
        targetClusterId: { type: Type.STRING, description: '가장 연관된 clusterId' },
        quickAngles: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '사용자가 선택·수정해 답할 수 있는 3개의 짧은 사고 실마리',
        },
      },
      required: ['type', 'question', 'whyAsked', 'targetClusterId', 'quickAngles'],
    },
  },
  required: ['sessionTitle', 'coreSentence', 'clusters', 'wordAssignments', 'firstQuestion'],
};

const STEP_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    sessionTitle: { type: Type.STRING, description: '더 선명해진 아이디어 짧은 제목' },
    coreSentence: { type: Type.STRING, description: '방금 답변을 반영해 한층 또렷해진 중심 한 문장 (반드시 1문장)' },
    discoveryNote: { type: Type.STRING, description: '이번 답변에서 새로 발견된 핵심 디테일 1줄 요약' },
    extractedWords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '답변에서 뽑아내어 가장자리에 새로 배치할 핵심 단어 1~3개 (각 2~10자)',
    },
    clusters: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
          role: { type: Type.STRING },
        },
        required: ['id', 'title', 'summary', 'role'],
      },
    },
    wordAssignments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          wordText: { type: Type.STRING, description: '기존 단어 또는 새로 뽑은 extractedWords의 텍스트' },
          clusterId: { type: Type.STRING },
        },
        required: ['wordText', 'clusterId'],
      },
    },
    nextQuestion: {
      type: Type.OBJECT,
      properties: {
        type: { type: Type.STRING, description: 'concrete 또는 wild' },
        question: { type: Type.STRING, description: '다음 단일 질문 1개' },
        whyAsked: { type: Type.STRING, description: '이 질문을 던지는 의도 1줄' },
        targetClusterId: { type: Type.STRING },
        quickAngles: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: ['type', 'question', 'whyAsked', 'targetClusterId', 'quickAngles'],
    },
  },
  required: [
    'sessionTitle',
    'coreSentence',
    'discoveryNote',
    'extractedWords',
    'clusters',
    'wordAssignments',
    'nextQuestion',
  ],
};

const REFRAME_QUESTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    type: { type: Type.STRING, description: 'concrete 또는 wild' },
    question: { type: Type.STRING },
    whyAsked: { type: Type.STRING },
    targetClusterId: { type: Type.STRING },
    quickAngles: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ['type', 'question', 'whyAsked', 'targetClusterId', 'quickAngles'],
};

const BRIEF_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    coreSentence: { type: Type.STRING, description: '최종 정제된 중심 한 문장' },
    elevatorPitch: { type: Type.STRING, description: '누구에게든 바로 설명할 수 있는 2~3문장의 명확한 소개' },
    targetAudience: { type: Type.STRING, description: '가장 먼저 이 아이디어를 반길 구체적 대상' },
    coreProblem: { type: Type.STRING, description: '해결하려는 핵심 결핍 또는 욕구' },
    uniqueTwist: { type: Type.STRING, description: '질문 과정에서 발견된 이 아이디어만의 엉뚱하거나 날카로운 차별점' },
    nextSteps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '내일 당장 실행해볼 수 있는 3가지 구체적 검증/구현 행동',
    },
  },
  required: ['coreSentence', 'elevatorPitch', 'targetAudience', 'coreProblem', 'uniqueTwist', 'nextSteps'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/mindmap/organize', async (req: Request, res: Response) => {
    try {
      const { words, preferredQuestionType } = req.body as {
        words?: IncomingWord[];
        preferredQuestionType?: 'concrete' | 'wild';
      };

      if (!Array.isArray(words) || words.length < 2) {
        res.status(400).json({ error: '최소 2개 이상의 단어를 입력해 주세요.' });
        return;
      }

      const questionHint =
        preferredQuestionType === 'wild'
          ? '첫 질문은 반드시 "wild"(엉뚱한 질문) 유형으로 던지세요.'
          : '첫 질문은 모호한 뼈대를 잡기 위해 "concrete"(구체화 질문) 유형으로 시작하세요.';

      const prompt = `사용자가 머릿속에서 꺼낸 초기 단어 목록입니다:
${words.map((w) => `- [id:${w.id}] "${w.text}"`).join('\n')}

요청 사항:
1. 이 단어들을 가장자리에서 안쪽으로 수렴시키는 3~4개의 중간 축(clusters: id는 c1, c2, c3...)으로 묶고, 모든 wordId를 가장 알맞은 clusterId에 배정하세요.
2. 아직 정보가 부족하므로, 현재 단어들만으로 추론할 수 있는 잠정적인 '중심 한 문장(coreSentence)'을 1문장으로 만드세요.
3. 스무고개 첫 번째 질문(firstQuestion)을 딱 1개 생성하세요. ${questionHint}`;

      const result = await generateJsonWithRetry(prompt, SYSTEM_PERSONA, ORGANIZE_SCHEMA);
      res.json(result);
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.post('/api/mindmap/step', async (req: Request, res: Response) => {
    try {
      const {
        words,
        clusters,
        coreSentence,
        qaHistory,
        currentQuestion,
        answer,
        nextPreferredType,
        focusWord,
      } = req.body as {
        words: IncomingWord[];
        clusters: IncomingCluster[];
        coreSentence: string;
        qaHistory: IncomingQA[];
        currentQuestion: { round: number; type: string; question: string };
        answer: string;
        nextPreferredType?: 'concrete' | 'wild';
        focusWord?: string;
      };

      if (!answer || !answer.trim()) {
        res.status(400).json({ error: '질문에 대한 답변을 입력해 주세요.' });
        return;
      }

      const nextRound = (currentQuestion?.round ?? qaHistory.length) + 1;
      const defaultType =
        nextPreferredType ?? (currentQuestion?.type === 'concrete' ? 'wild' : nextRound % 2 === 0 ? 'wild' : 'concrete');

      const prompt = `현재 역 마인드맵 상태:
- 현재 중심 한 문장: "${coreSentence}"
- 현재 중간 수렴 축(clusters):
${clusters.map((c) => `  * ${c.id} (${c.title} / ${c.role}): ${c.summary}`).join('\n')}
- 현재 가장자리 단어들:
${words.map((w) => `  * "${w.text}" (축: ${w.clusterId || '미정'})`).join('\n')}
- 지금까지의 스무고개 기록:
${qaHistory.length ? qaHistory.map((q) => `  Q${q.round}[${q.type}]: ${q.question}\n  A${q.round}: ${q.answer}`).join('\n') : '  (첫 질문 단계)'}

방금 진행된 질문과 사용자의 답변:
- 질문 ${currentQuestion.round} [${currentQuestion.type}]: "${currentQuestion.question}"
- 사용자 답변: "${answer.trim()}"

요청 사항:
1. 사용자의 답변에서 아이디어의 숨은 디테일이 담긴 새 키워드 1~3개(extractedWords)를 뽑아 가장자리에 추가하세요. (기존 단어와 중복되지 않고 짧고 선명한 명사/구절)
2. 기존 축을 유지하거나 필요 시 최대 5개까지 다듬고, 기존 단어 및 새 extractedWords를 가장 적절한 clusterId에 배정하세요(wordAssignments).
3. 방금 알게 된 디테일을 반영하여 중심 한 문장(coreSentence)을 이전보다 훨씬 구체적이고 매력적인 단 한 문장으로 업그레이드하세요.
4. 다음 ${nextRound}번째 질문(nextQuestion)을 딱 1개 생성하세요.
   - 이번 질문 유형 지시: "${defaultType}" (${defaultType === 'wild' ? '엉뚱하지만 본질을 찌르는 상상/역발상 질문' : '구체적인 상황, 사용자, 작동 방식을 좁혀주는 날카로운 질문'})
   ${focusWord ? `- 특히 사용자가 관심 둔 단어 "${focusWord}"를 파고드는 질문을 만드세요.` : ''}`;

      const result = await generateJsonWithRetry(prompt, SYSTEM_PERSONA, STEP_SCHEMA);
      res.json(result);
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.post('/api/mindmap/reframe-question', async (req: Request, res: Response) => {
    try {
      const { words, clusters, coreSentence, qaHistory, requestedType, focusClusterTitle, focusWord, previousQuestion } =
        req.body as {
          words: IncomingWord[];
          clusters: IncomingCluster[];
          coreSentence: string;
          qaHistory: IncomingQA[];
          requestedType: 'concrete' | 'wild';
          focusClusterTitle?: string;
          focusWord?: string;
          previousQuestion?: string;
        };

      const prompt = `현재 역 마인드맵 상태:
- 중심 한 문장: "${coreSentence}"
- 수렴 축: ${clusters.map((c) => `${c.id}:${c.title}`).join(', ')}
- 가장자리 단어: ${words.map((w) => w.text).join(', ')}
- 기존 Q&A 수: ${qaHistory.length}회
${previousQuestion ? `- 직전에 제시했으나 사용자가 바꾸길 원한 질문: "${previousQuestion}"` : ''}

요청 사항:
사용자가 "${requestedType === 'wild' ? '엉뚱한 질문' : '구체화 질문'}" 각도로 새로운 단일 질문을 요청했습니다.
${focusWord ? `특히 "${focusWord}" 단어를 중심에 두고 질문하세요.` : ''}
${focusClusterTitle ? `특히 "${focusClusterTitle}" 축이 더 뚜렷해지도록 질문하세요.` : ''}
직전 질문과 겹치지 않는 신선한 단일 질문과 quickAngles 3개를 생성하세요. type은 반드시 "${requestedType}"으로 반환하세요.`;

      const result = await generateJsonWithRetry(prompt, SYSTEM_PERSONA, REFRAME_QUESTION_SCHEMA);
      res.json(result);
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.post('/api/mindmap/brief', async (req: Request, res: Response) => {
    try {
      const { words, clusters, coreSentence, qaHistory } = req.body as {
        words: IncomingWord[];
        clusters: IncomingCluster[];
        coreSentence: string;
        qaHistory: IncomingQA[];
      };

      const prompt = `지금까지 수렴된 역 마인드맵 전체 데이터를 바탕으로, 실제로 바로 활용할 수 있는 아이디어 정리 브리프를 작성하세요.

- 중심 한 문장: "${coreSentence}"
- 수렴 축:
${clusters.map((c) => `  * ${c.title}: ${c.summary}`).join('\n')}
- 가장자리 단어들: ${words.map((w) => w.text).join(', ')}
- 스무고개 발견 기록:
${qaHistory.map((q) => `  Q${q.round}[${q.type}]: ${q.question}\n  A${q.round}: ${q.answer}`).join('\n')}

활용하기 쉽도록 명확하고 군더더기 없는 실전 문서로 정리해 주세요.`;

      const result = await generateJsonWithRetry(prompt, SYSTEM_PERSONA, BRIEF_SCHEMA);
      res.json(result);
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: '요청하신 API 경로를 찾을 수 없습니다.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Reverse Mind Map server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
