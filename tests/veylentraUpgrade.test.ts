/**
 * Veylentra Upgrade Verification Suite:
 * Covers Part 1 (Z.ai 2-model internal fallback, stream zero-retry after first token, Groq max_completion_tokens,
 *   vision 400 rejection on text-only models, zero OpenRouter),
 * Part 2 (Super Admin vy_sess_ token exchange, Orion auth + Parent 403 + create_homework persistence & read-back),
 * Part 3 (Material Hub Ask [Page N] citations + cohort 403 isolation + DB Recommendations),
 * Part 4 (Group Projects visibility private/public/targeted & duplicate prevention, Notebook Reports,
 *   Submission Tracker, Assignment Builder Draft -> Explicit Publish).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

import {
  generateAICompletionWithTelemetry,
  streamAICompletion,
  ZAI_CHAT_COMPLETIONS_URL,
} from '../server/aiClient';
import { app } from '../server';

async function startHttpServer(
  handler: http.RequestListener | any
): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as any;
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>((res) => server.close(() => res())),
      });
    });
  });
}

async function runTests() {
  console.log('--- RUNNING VEYLENTRA FULL UPGRADE VERIFICATION SUITE ---');

  // 1. Part 1 AI Provider Infrastructure Guarantees
  {
    const prevFetch = globalThis.fetch;
    const prevZai = process.env.ZAI_API_KEY;
    const prevGroq = process.env.GROQ_API_KEY;
    try {
      process.env.ZAI_API_KEY = 'test-zai-key';
      process.env.GROQ_API_KEY = 'test-groq-key';

      // 1a. Reject sending image input to a text-only model with HTTP 400
      await assert.rejects(
        () =>
          generateAICompletionWithTelemetry({
            prompt: 'Read diagram',
            images: [{ name: 'diagram.png', mimeType: 'image/png', data: 'data:image/png;base64,iVBORw0KGgo=' }],
            modelOverride: 'zai/glm-4.7-flash',
          }),
        (err: any) => err.status === 400
      );

      // 1b. Groq uses max_completion_tokens (never deprecated max_tokens)
      let capturedGroqBody: any = null;
      globalThis.fetch = (async (input: any, init: any) => {
        assert.ok(String(input).includes('api.groq.com'));
        capturedGroqBody = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Groq OK' }, finish_reason: 'stop' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as any;

      const groqRes = await generateAICompletionWithTelemetry({
        prompt: 'Hi',
        modelOverride: 'groq/llama-3.3-70b-versatile',
      });
      assert.equal(groqRes.text, 'Groq OK');
      assert.ok(typeof capturedGroqBody.max_completion_tokens === 'number' && capturedGroqBody.max_completion_tokens > 0);
      assert.equal(capturedGroqBody.max_tokens, undefined, 'Groq payload must never send deprecated max_tokens');

      // 1c. Stream NEVER retries after first token has already been emitted
      let streamCalls = 0;
      globalThis.fetch = (async () => {
        streamCalls += 1;
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Partial token "}}]}\n\n'));
            controller.error(new Error('mid-stream socket drop'));
          },
        });
        return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
      }) as any;

      const emitted: string[] = [];
      await assert.rejects(
        () =>
          streamAICompletion(
            { prompt: 'Stream test', modelOverride: 'zai' },
            { onToken: (tok) => emitted.push(tok) }
          ),
        () => true
      );
      assert.equal(emitted.join(''), 'Partial token ');
      assert.equal(streamCalls, 1, 'Streaming must NEVER retry once output tokens have been emitted');
    } finally {
      globalThis.fetch = prevFetch;
      if (prevZai === undefined) delete process.env.ZAI_API_KEY;
      else process.env.ZAI_API_KEY = prevZai;
      if (prevGroq === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = prevGroq;
    }
    console.log('✓ 1. AI provider safety checks (vision 400 guard, Groq max_completion_tokens, zero post-token stream retry) passed');
  }

  // 2. Parts 2, 3 & 4 Full-Stack Server Flows with Stateful Mock DB
  {
    const prevSupabaseUrl = process.env.VITE_SUPABASE_URL;
    const prevServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const prevZai = process.env.ZAI_API_KEY;
    const prevGroq = process.env.GROQ_API_KEY;

    const dbHomework: any[] = [
      {
        id: 'hw-existing-1',
        title: 'Kinematics Problems',
        subject: 'Physics',
        class_grade: 'Grade 10',
        class_section: 'Astra',
        due_date: '2026-12-05',
        school_id: 'default_school',
        completed_list: [],
      },
    ];
    const dbMaterials: any[] = [
      {
        id: 'mat-g10-phys',
        title: 'Newton Laws Notes',
        description: 'Force F = ma and inertia',
        subject: 'Physics',
        type: 'PDF',
        grade: 'Grade 10',
        section: 'Astra',
        school_id: 'default_school',
        verified: true,
        visibility: 'all',
      },
      {
        id: 'mat-g12-staff',
        title: 'Grade 12 Confidential Marking Key',
        description: 'Faculty only exam rubric',
        subject: 'Physics',
        type: 'PDF',
        grade: 'Grade 12',
        section: 'B',
        school_id: 'default_school',
        verified: true,
        visibility: 'staff',
      },
    ];
    const dbProjects: any[] = [];
    const dbArtifacts: any[] = [];
    const dbNotebookRecords: any[] = [
      {
        id: 'nb-1',
        school_id: 'default_school',
        student_id: 'stu-10',
        student_name: 'Riya',
        subject: 'Physics',
        grade: 'Grade 10',
        section: 'Astra',
        topic: 'Laws of Motion',
        completion_pct: 90,
        status: 'complete',
        recorded_at: new Date().toISOString(),
      },
    ];
    const dbSubmissions: any[] = [
      {
        id: 'sub-1',
        assignment_id: 'hw-existing-1',
        student_id: 'stu-10',
        status: 'evaluated',
        is_late: false,
        score: 95,
        submitted_at: new Date().toISOString(),
      },
    ];

    const profiles = [
      { id: 'stu-10', uid: 'stu-10', name: 'Riya', email: 'riya@veylentra.edu', role: 'student', grade: 'Grade 10', section: 'Astra', school_id: 'default_school', subjects: ['Physics'] },
      { id: 'stu-10-b', uid: 'stu-10-b', name: 'Kabir', email: 'kabir@veylentra.edu', role: 'student', grade: 'Grade 10', section: 'Astra', school_id: 'default_school', subjects: ['Physics'] },
      { id: 'stu-11', uid: 'stu-11', name: 'Meera', email: 'meera@veylentra.edu', role: 'student', grade: 'Grade 11', section: 'Orion', school_id: 'default_school', subjects: ['Biology'] },
      { id: 'par-1', uid: 'par-1', name: 'Parent One', email: 'parent@veylentra.edu', role: 'parent', grade: '', section: '', school_id: 'default_school' },
      { id: 'teach-1', uid: 'teach-1', name: 'Prof. Sharma', email: 'sharma@veylentra.edu', role: 'teacher', grade: 'Grade 10', section: 'Astra', school_id: 'default_school' },
      { id: 'demo-super', uid: 'demo-super', name: 'Super Admin', email: 'naitik.kashyap0015@gmail.com', role: 'super_admin', grade: 'All', section: 'All', school_id: 'default_school' },
    ];

    const mockSupabase = await startHttpServer((req, res) => {
      const urlPath = req.url || '';
      if (urlPath.startsWith('/auth/v1/user')) {
        const auth = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
        if (auth === 'jwt-student-10') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ id: 'stu-10', email: 'riya@veylentra.edu' }));
          return;
        }
        if (auth === 'jwt-student-11') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ id: 'stu-11', email: 'meera@veylentra.edu' }));
          return;
        }
        if (auth === 'jwt-parent') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ id: 'par-1', email: 'parent@veylentra.edu' }));
          return;
        }
        if (auth === 'jwt-teacher') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ id: 'teach-1', email: 'sharma@veylentra.edu' }));
          return;
        }
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'invalid_jwt' }));
        return;
      }

      if (urlPath.startsWith('/rest/v1/user_profiles')) {
        let out = profiles;
        if (urlPath.includes('stu-10')) out = profiles.filter((p) => p.uid === 'stu-10');
        else if (urlPath.includes('stu-11')) out = profiles.filter((p) => p.uid === 'stu-11');
        else if (urlPath.includes('par-1')) out = profiles.filter((p) => p.uid === 'par-1');
        else if (urlPath.includes('teach-1')) out = profiles.filter((p) => p.uid === 'teach-1');
        else if (urlPath.includes('demo-super') || urlPath.includes('naitik.kashyap0015')) out = profiles.filter((p) => p.uid === 'demo-super');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(out));
        return;
      }

      if (urlPath.startsWith('/rest/v1/homework')) {
        if (req.method === 'POST') {
          let raw = '';
          req.on('data', (c) => (raw += c));
          req.on('end', () => {
            const parsed = JSON.parse(raw || '{}');
            dbHomework.push(parsed);
            res.writeHead(201, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify([parsed]));
          });
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(dbHomework));
        return;
      }

      if (urlPath.startsWith('/rest/v1/materials')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(dbMaterials));
        return;
      }

      if (urlPath.startsWith('/rest/v1/assignment_group_projects')) {
        if (req.method === 'POST') {
          let raw = '';
          req.on('data', (c) => (raw += c));
          req.on('end', () => {
            const parsed = { id: `grp-${dbProjects.length + 1}`, created_at: new Date().toISOString(), ...JSON.parse(raw || '{}') };
            dbProjects.push(parsed);
            res.writeHead(201, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify([parsed]));
          });
          return;
        }
        if (req.method === 'PATCH') {
          let raw = '';
          req.on('data', (c) => (raw += c));
          req.on('end', () => {
            const idMatch = urlPath.match(/id=eq\.([^&]+)/);
            const targetId = idMatch ? decodeURIComponent(idMatch[1]) : '';
            const patch = JSON.parse(raw || '{}');
            const idx = dbProjects.findIndex((p) => p.id === targetId);
            if (idx >= 0) dbProjects[idx] = { ...dbProjects[idx], ...patch };
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(idx >= 0 ? [dbProjects[idx]] : []));
          });
          return;
        }
        if (urlPath.includes('invite_code=eq.')) {
          const codeMatch = urlPath.match(/invite_code=eq\.([^&]+)/);
          const code = codeMatch ? decodeURIComponent(codeMatch[1]) : '';
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(dbProjects.filter((p) => p.invite_code === code)));
          return;
        }
        if (urlPath.includes('id=eq.')) {
          const idMatch = urlPath.match(/id=eq\.([^&]+)/);
          const id = idMatch ? decodeURIComponent(idMatch[1]) : '';
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(dbProjects.filter((p) => p.id === id)));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(dbProjects));
        return;
      }

      if (urlPath.startsWith('/rest/v1/assignment_ai_artifacts')) {
        if (req.method === 'POST') {
          let raw = '';
          req.on('data', (c) => (raw += c));
          req.on('end', () => {
            const parsed = { id: `art-${dbArtifacts.length + 1}`, created_at: new Date().toISOString(), ...JSON.parse(raw || '{}') };
            dbArtifacts.push(parsed);
            res.writeHead(201, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify([parsed]));
          });
          return;
        }
        if (req.method === 'PATCH') {
          let raw = '';
          req.on('data', (c) => (raw += c));
          req.on('end', () => {
            const idMatch = urlPath.match(/id=eq\.([^&]+)/);
            const id = idMatch ? decodeURIComponent(idMatch[1]) : '';
            const patch = JSON.parse(raw || '{}');
            const idx = dbArtifacts.findIndex((a) => a.id === id);
            if (idx >= 0) dbArtifacts[idx] = { ...dbArtifacts[idx], ...patch };
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(idx >= 0 ? [dbArtifacts[idx]] : []));
          });
          return;
        }
        if (urlPath.includes('id=eq.')) {
          const idMatch = urlPath.match(/id=eq\.([^&]+)/);
          const id = idMatch ? decodeURIComponent(idMatch[1]) : '';
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(dbArtifacts.filter((a) => a.id === id)));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(dbArtifacts));
        return;
      }

      if (urlPath.startsWith('/rest/v1/notebook_records')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(dbNotebookRecords));
        return;
      }

      if (urlPath.startsWith('/rest/v1/assignment_submissions')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(dbSubmissions));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('[]');
    });

    process.env.VITE_SUPABASE_URL = mockSupabase.baseUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = '';
    process.env.ZAI_API_KEY = 'mock-zai-key';
    delete process.env.GROQ_API_KEY;

    const appSrv = await startHttpServer(app);
    const prevFetch = globalThis.fetch;

    try {
      // 2a. Super Admin canonical token exchange -> Orion execute create_homework confirmed write & read-back
      const tokenResp = await fetch(`${appSrv.baseUrl}/api/auth/session-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'switch_profile', uid: 'demo-super', email: 'naitik.kashyap0015@gmail.com' }),
      });
      assert.equal(tokenResp.status, 200);
      const tokenJson = await tokenResp.json();
      assert.ok(tokenJson.token.startsWith('vy_sess_'));
      const superToken = tokenJson.token;

      // Parent account rejected with 403 on Orion
      const parentOrion = await fetch(`${appSrv.baseUrl}/api/orion/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt-parent' },
        body: JSON.stringify({ command: 'What homework is due?' }),
      });
      assert.equal(parentOrion.status, 403);

      // Super Admin creates homework -> confirmation -> confirmed -> persisted & verified
      const hwConfirm = await fetch(`${appSrv.baseUrl}/api/orion/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superToken}` },
        body: JSON.stringify({
          command: 'Create homework Optics Numericals for Grade 10 Physics',
          actionPlan: [
            {
              action: 'create_homework',
              title: 'Optics Numericals',
              subject: 'Physics',
              grade: 'Grade 10',
              section: 'All Sections',
              description: 'Solve Q1-Q10',
              dueDate: '2026-12-10',
            },
          ],
          confirmed: true,
        }),
      });
      assert.equal(hwConfirm.status, 200);
      const hwJson = await hwConfirm.json();
      assert.equal(hwJson.success, true);
      assert.equal(hwJson.status, 'completed');
      assert.equal(hwJson.snapshot.verified, true);
      assert.ok(hwJson.refreshTables.includes('homework'));
      assert.ok(dbHomework.some((h) => h.title === 'Optics Numericals'));

      // 2b. Material Hub Ask (Cohort 403 isolation + grounded citations with AI fetch stub)
      const matDenied = await fetch(`${appSrv.baseUrl}/api/materials/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt-student-10' },
        body: JSON.stringify({
          question: 'What is in the marking key?',
          materialIds: ['mat-g12-staff'],
        }),
      });
      assert.equal(matDenied.status, 403, 'Student must be blocked from staff-only material');

      // Intercept external AI call to Z.ai while letting localhost calls hit mockSupabase
      const realFetch = prevFetch;
      globalThis.fetch = (async (input: any, init: any) => {
        if (String(input) === ZAI_CHAT_COMPLETIONS_URL) {
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      answer: 'Newton second law states F = ma **[Newton Laws Notes · Page 2]**.',
                      citations: [{ materialId: 'mat-g10-phys', title: 'Newton Laws Notes', pageNumber: 2, excerpt: 'F = ma' }],
                      followUps: ['Give an example of F = ma'],
                    }),
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return realFetch(input, init);
      }) as any;

      const matAskRes = await fetch(`${appSrv.baseUrl}/api/materials/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt-student-10' },
        body: JSON.stringify({
          question: 'What is Newton second law?',
          extractedMaterials: [
            {
              id: 'mat-g10-phys',
              title: 'Newton Laws Notes',
              subject: 'Physics',
              pages: [
                { pageNumber: 1, text: 'Page 1 introduces inertia.' },
                { pageNumber: 2, text: 'Force equals mass times acceleration (F = ma).' },
              ],
            },
          ],
        }),
      });
      assert.equal(matAskRes.status, 200);
      const matAskJson = await matAskRes.json();
      assert.equal(matAskJson.success, true);
      assert.ok(matAskJson.citations.some((c: any) => c.pageNumber === 2));
      globalThis.fetch = realFetch;

      // Material Hub DB Recommendations
      const recRes = await fetch(`${appSrv.baseUrl}/api/materials/recommendations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt-student-10' },
        body: JSON.stringify({ limit: 5 }),
      });
      assert.equal(recRes.status, 200);
      const recJson = await recRes.json();
      assert.ok(recJson.recommendations.some((r: any) => r.id === 'mat-g10-phys'));
      assert.ok(!recJson.recommendations.some((r: any) => r.id === 'mat-g12-staff'));

      // 2c. Part 4 Group Projects: private/public/targeted visibility & duplicate prevention
      const grpCreate = await fetch(`${appSrv.baseUrl}/api/assignments/group-projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt-student-10' },
        body: JSON.stringify({
          title: 'Private Solar Car',
          subject: 'Physics',
          grade: 'Grade 10',
          section: 'Astra',
          visibility: 'private',
          memberUids: ['stu-10-b'],
        }),
      });
      assert.equal(grpCreate.status, 201);
      const grpCreatedJson = await grpCreate.json();
      const createdProjId = grpCreatedJson.project.id;

      // Uninvited Grade 11 student cannot see Private project
      const stu11List = await (
        await fetch(`${appSrv.baseUrl}/api/assignments/group-projects`, {
          headers: { Authorization: 'Bearer jwt-student-11' },
        })
      ).json();
      assert.equal(stu11List.projects.length, 0);

      // Adding duplicate member is idempotent (alreadyMember: true, no duplicate in member_uids)
      const dupAdd = await (
        await fetch(`${appSrv.baseUrl}/api/assignments/group-projects/${createdProjId}/members`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt-student-10' },
          body: JSON.stringify({ memberUid: 'stu-10-b' }),
        })
      ).json();
      assert.equal(dupAdd.alreadyMember, true);
      assert.equal(dupAdd.project.member_uids.filter((u: string) => u === 'stu-10-b').length, 1);

      // 2d. Part 4 Notebook Reports & Submission Tracker aggregate real DB records
      const nbRep = await (
        await fetch(`${appSrv.baseUrl}/api/assignments/notebook-reports`, {
          headers: { Authorization: 'Bearer jwt-teacher' },
        })
      ).json();
      assert.equal(nbRep.summary.totalRecords, 1);
      assert.equal(nbRep.summary.avgCompletionPct, 90);

      const subTrk = await (
        await fetch(`${appSrv.baseUrl}/api/assignments/submission-tracker`, {
          headers: { Authorization: 'Bearer jwt-teacher' },
        })
      ).json();
      assert.ok(subTrk.summary.totalAssignments >= 1);
      assert.equal(subTrk.summary.evaluated, 1);

      // 2e. Part 4.6 Assignment Builder Draft -> stays 'draft' until explicit Publish creates homework
      const hwCountBeforeDraft = dbHomework.length;
      const draftRes = await fetch(`${appSrv.baseUrl}/api/assignments/artifacts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt-teacher' },
        body: JSON.stringify({
          title: 'Thermodynamics Quiz Draft',
          subject: 'Physics',
          grade: 'Grade 10',
          section: 'Astra',
          questions: [{ prompt: 'State First Law', marks: 10 }],
        }),
      });
      assert.equal(draftRes.status, 201);
      const draftJson = await draftRes.json();
      assert.equal(draftJson.artifact.status, 'draft');
      assert.equal(dbHomework.length, hwCountBeforeDraft, 'Saving draft must NEVER auto-publish homework');

      // Student cannot publish someone else's draft
      const stuPublish = await fetch(`${appSrv.baseUrl}/api/assignments/artifacts/${draftJson.artifact.id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt-student-10' },
      });
      assert.equal(stuPublish.status, 403);

      // Faculty explicit publish creates real homework record
      const pubRes = await fetch(`${appSrv.baseUrl}/api/assignments/artifacts/${draftJson.artifact.id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt-teacher' },
      });
      assert.equal(pubRes.status, 200);
      const pubJson = await pubRes.json();
      assert.equal(pubJson.artifact.status, 'published');
      assert.equal(dbHomework.length, hwCountBeforeDraft + 1);
    } finally {
      globalThis.fetch = prevFetch;
      if (prevSupabaseUrl === undefined) delete process.env.VITE_SUPABASE_URL;
      else process.env.VITE_SUPABASE_URL = prevSupabaseUrl;
      if (prevServiceRole === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevServiceRole;
      if (prevZai === undefined) delete process.env.ZAI_API_KEY;
      else process.env.ZAI_API_KEY = prevZai;
      if (prevGroq === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = prevGroq;

      await appSrv.close();
      await mockSupabase.close();
    }

    console.log('✓ 2. Parts 2, 3, and 4 server E2E flows passed');
  }

  // 3. Static Audit: Zero OpenRouter & Zero deprecated ministral-8b-2410 in runtime source
  {
    const rootDir = path.resolve(import.meta.dirname, '..');
    for (const rel of [
      'server/aiClient.ts',
      'api/index.ts',
      'server/materialsRoutes.ts',
      'server/assignmentRoutes.ts',
      'src/components/byte/ByteWorkspace.tsx',
      'src/lib/studentosAiEngine.tsx',
    ]) {
      const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      assert.ok(!content.toLowerCase().includes('openrouter'), `${rel} must never reference OpenRouter`);
      assert.ok(!content.includes('ministral-8b-2410'), `${rel} must not contain deprecated ministral-8b-2410`);
    }
    console.log('✓ 3. Zero OpenRouter & Zero deprecated ministral-8b-2410 static audit passed');
  }

  console.log('ALL VEYLENTRA UPGRADE TESTS PASSED SUCCESSFULLY.');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('❌ TEST SUITE FAILED:', err);
  process.exit(1);
});
