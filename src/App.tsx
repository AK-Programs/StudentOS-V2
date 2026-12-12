import React, { useState } from 'react';
import { Sparkles, Brain, Compass, Shield, BookOpen, GraduationCap, Camera, Settings } from 'lucide-react';
import { LearningTwinDashboard } from './components/learningTwin/LearningTwinDashboard';
import type { UserProfile, Task } from './types';

export default function App() {
  const [currentUser] = useState<UserProfile>({
    uid: 'user-1',
    name: 'Aarav Sharma',
    email: 'aarav@veylentra.edu',
    role: 'student',
    grade: 'Grade 9',
    section: 'B',
    schoolId: 'school-1'
  });
  const [tasks] = useState<Task[]>([
    { id: 't1', title: 'Cell Biology Quiz', subject: 'Biology', completed: true, dueDate: '2026-12-10' },
    { id: 't2', title: 'Algebra Practice Set', subject: 'Mathematics', completed: false, dueDate: '2026-12-15' }
  ]);

  const [activeTab, setActiveTab] = useState<'study_hub' | 'hololab' | 'ar_world'>('study_hub');
  const [studyHubSubTab, setStudyHubSubTab] = useState<'dashboard' | 'learning_twin' | 'flashcards' | 'planner'>('learning_twin');
  const [aiVoiceEnabled, setAiVoiceEnabled] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState('Easton');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur-md sticky top-0 z-40 px-4 sm:px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-sky-500 flex items-center justify-center shadow-md shadow-indigo-500/20">
            <Brain className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white flex items-center gap-2">
              <span>Veylentra</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Byte &amp; Kreylis AI
              </span>
            </h1>
            <p className="text-[11px] text-slate-400">Academic Intelligence &amp; AR Ecosystem</p>
          </div>
        </div>

        {/* Global Nav Tabs */}
        <div className="flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('study_hub')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'study_hub' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Study Hub</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('hololab')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'hololab' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>HoloLab</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ar_world')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'ar_world' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>AR World</span>
          </button>
        </div>

        {/* User & Voice Status */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex flex-col text-right">
            <span className="text-xs font-semibold text-white">{currentUser.name}</span>
            <span className="text-[10px] text-slate-400">{currentUser.grade}</span>
          </div>
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-sky-500 to-emerald-400 flex items-center justify-center text-xs font-bold text-slate-950">
            {currentUser.name.slice(0, 2).toUpperCase()}
          </div>
        </div>
      </header>

      {/* Main Workspace Body */}
      <main className="flex-1 p-4 sm:p-6 max-w-7xl mx-auto w-full">
        {activeTab === 'study_hub' && (
          <div className="space-y-6">
            {/* Study Hub Sub-nav */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStudyHubSubTab('dashboard')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    studyHubSubTab === 'dashboard' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Study Hub Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => setStudyHubSubTab('learning_twin')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    studyHubSubTab === 'learning_twin' ? 'bg-sky-600/20 text-sky-300 border border-sky-500/40' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Learning Twin
                </button>
              </div>

              {/* Phonon TTS Voice Switch & Voice Picker */}
              <div className="flex items-center gap-3 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl text-xs">
                <span className="text-slate-400">AI Voice (Phonon):</span>
                <button
                  type="button"
                  onClick={() => setAiVoiceEnabled((v) => !v)}
                  className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer ${
                    aiVoiceEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {aiVoiceEnabled ? 'On' : 'Off'}
                </button>
                <select
                  value={selectedVoice}
                  onChange={(e) => setSelectedVoice(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-200"
                >
                  <optgroup label="English Male">
                    <option value="Easton">Easton (US)</option>
                    <option value="Micah">Micah (US)</option>
                    <option value="Trevor">Trevor (UK)</option>
                    <option value="Russell">Russell (US)</option>
                  </optgroup>
                  <optgroup label="English Female">
                    <option value="Zoey">Zoey (US)</option>
                    <option value="Harper">Harper (UK)</option>
                    <option value="Freya">Freya (UK)</option>
                  </optgroup>
                </select>
              </div>
            </div>

            {studyHubSubTab === 'learning_twin' ? (
              <LearningTwinDashboard
                currentUser={currentUser}
                tasks={tasks}
                onNavigateTarget={(target) => {
                  if (target.subTab) {
                    setStudyHubSubTab(target.subTab as any);
                  }
                }}
                onBackToStudyHub={() => setStudyHubSubTab('dashboard')}
              />
            ) : (
              <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-4">
                <BookOpen className="w-10 h-10 text-sky-400 mx-auto" />
                <h2 className="text-lg font-bold text-white">Study Hub Dashboard</h2>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Access your flashcards, study planner sessions, assignments, and your evidence-based Learning Twin.
                </p>
                <button
                  type="button"
                  onClick={() => setStudyHubSubTab('learning_twin')}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Open Learning Twin →
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'hololab' && (
          <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-4">
            <Compass className="w-10 h-10 text-emerald-400 mx-auto" />
            <h2 className="text-lg font-bold text-white">Veylentra HoloLab</h2>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Immersive 3D interactive simulations for physics, biology, and chemistry. Switch to AR World for MediaPipe gesture control.
            </p>
          </div>
        )}

        {activeTab === 'ar_world' && (
          <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-4">
            <Camera className="w-10 h-10 text-sky-400 mx-auto" />
            <h2 className="text-lg font-bold text-white">AR World (MediaPipe Hand Tracking)</h2>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Real-time camera hand tracking active with 21-landmark virtual hand skeleton and 10 non-overlapping gestures.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
