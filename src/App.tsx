import React, { useState, useRef, useEffect } from 'react';
import { Camera, Sparkles, RefreshCw, Moon, Star, Book, MessageCircle, Send, Save, ChevronLeft, History } from 'lucide-react';
import { GoogleGenAI } from '@google/genai';
import ReactMarkdown from 'react-markdown';

// Initialize Gemini
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

interface JournalEntry {
  id: string;
  date: string;
  name: string;
  dob: string;
  zodiac: string;
  planet: string;
  question: string;
  reading: string;
  notes: string;
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

const getZodiacSign = (day: number, month: number) => {
  if ((month == 1 && day >= 20) || (month == 2 && day <= 18)) return "Aquarius";
  if ((month == 2 && day >= 19) || (month == 3 && day <= 20)) return "Pisces";
  if ((month == 3 && day >= 21) || (month == 4 && day <= 19)) return "Aries";
  if ((month == 4 && day >= 20) || (month == 5 && day <= 20)) return "Taurus";
  if ((month == 5 && day >= 21) || (month == 6 && day <= 20)) return "Gemini";
  if ((month == 6 && day >= 21) || (month == 7 && day <= 22)) return "Cancer";
  if ((month == 7 && day >= 23) || (month == 8 && day <= 22)) return "Leo";
  if ((month == 8 && day >= 23) || (month == 9 && day <= 22)) return "Virgo";
  if ((month == 9 && day >= 23) || (month == 10 && day <= 22)) return "Libra";
  if ((month == 10 && day >= 23) || (month == 11 && day <= 21)) return "Scorpio";
  if ((month == 11 && day >= 22) || (month == 12 && day <= 21)) return "Sagittarius";
  if ((month == 12 && day >= 22) || (month == 1 && day <= 19)) return "Capricorn";
  return "Unknown";
}

const getRulingPlanet = (zodiac: string) => {
  const planets: Record<string, string> = {
    "Aries": "Mars", "Taurus": "Venus", "Gemini": "Mercury", "Cancer": "Moon",
    "Leo": "Sun", "Virgo": "Mercury", "Libra": "Venus", "Scorpio": "Pluto & Mars",
    "Sagittarius": "Jupiter", "Capricorn": "Saturn", "Aquarius": "Uranus & Saturn", "Pisces": "Neptune & Jupiter"
  };
  return planets[zodiac] || "Unknown";
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'reading' | 'journal'>('reading');
  
  // Reading State
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [question, setQuestion] = useState('');
  const [tarotImage, setTarotImage] = useState<string | null>(null);
  const [tarotDescription, setTarotDescription] = useState('');
  const [reading, setReading] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [capturingType, setCapturingType] = useState<'tarot' | null>(null);
  
  // Astrology Data
  const [astrologyData, setAstrologyData] = useState<{zodiac: string, planet: string} | null>(null);

  // Chat State
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);

  // Journal State
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [isSaved, setIsSaved] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<JournalEntry | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem('tarotJournal');
    if (saved) {
      try {
        setJournalEntries(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse journal entries");
      }
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'reading' && !reading && capturingType) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [activeTab, reading, capturingType]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatHistory]);

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err) {
      console.error("Error accessing camera:", err);
      setError("Unable to access camera.");
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  const captureImage = (e: React.MouseEvent) => {
    e.preventDefault();
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Draw image as a square crop from the center
        const size = Math.min(canvas.width, canvas.height);
        const x = (canvas.width - size) / 2;
        const y = (canvas.height - size) / 2;
        ctx.drawImage(video, x, y, size, size, 0, 0, canvas.width, canvas.height);
        
        const dataUrl = canvas.toDataURL('image/jpeg');
        if (capturingType === 'tarot') {
          setTarotImage(dataUrl);
        }
        setCapturingType(null);
        stopCamera();
      }
    }
  };

  const retakeImage = (type: 'tarot') => {
    setTarotImage(null);
    setCapturingType(type);
  };

  const resetAll = () => {
    setName('');
    setDob('');
    setQuestion('');
    setTarotImage(null);
    setTarotDescription('');
    setReading(null);
    setError(null);
    setChatHistory([]);
    setIsSaved(false);
    setAstrologyData(null);
    setCapturingType(null);
  };

  const getReading = async () => {
    if (!name || !dob) {
      setError("Please complete your name and date of birth.");
      return;
    }

    if (!tarotImage && !tarotDescription.trim()) {
      setError("Please provide a photo or description of your cards.");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const dateObj = new Date(dob);
      const zodiac = getZodiacSign(dateObj.getDate(), dateObj.getMonth() + 1);
      const planet = getRulingPlanet(zodiac);
      setAstrologyData({ zodiac, planet });

      const tarotBase64 = tarotImage ? tarotImage.split(',')[1] : null;

      const prompt = `You are a mystical, wise, and intuitive Tarot reader.
Your client's name is ${name} and their date of birth is ${dob}.
Based on their date of birth, their zodiac sign is ${zodiac} ruled by the planet ${planet}.
${tarotDescription ? `The client has described their cards as: "${tarotDescription}"` : ''}
${tarotImage ? `The client has also provided a photo of the cards they drew.` : 'The client has provided their cards for interpretation.'}
${question ? `The client has a specific question: "${question}"` : ''}

Your tasks:
1. Explain how the position of the stars (zodiac ${zodiac} and planet ${planet}) influences their current energy and the interpretation of the cards.
2. Interpret the specific cards provided in the description or photo.
3. Provide a deep reading, "connecting the dots" between their astrology and the Tarot cards. ${question ? 'Make sure to answer their specific question through the card interpretation.' : ''}
4. Use poetic, mystical English, while still providing positive and empowering guidance.

Format your answer using neat Markdown.`;

      const parts: any[] = [
        { text: prompt }
      ];

      if (tarotBase64) {
        parts.push({ inlineData: { mimeType: 'image/jpeg', data: tarotBase64 } });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: {
          parts: parts
        }
      });

      const resultText = response.text || "No message from the universe at this time.";
      setReading(resultText);
      setChatHistory([{ role: 'model', text: "I have read your energy and cards. Are there any parts of the reading you would like to ask more about?" }]);
    } catch (err) {
      console.error("Error generating reading:", err);
      setError("An error occurred while reading your energy. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const sendChatMessage = async () => {
    if (!chatInput.trim() || !reading) return;

    const userMsg = chatInput;
    setChatInput('');
    setChatHistory(prev => [...prev, { role: 'user', text: userMsg }]);
    setIsChatting(true);

    try {
      const chatPrompt = `You are the same Tarot reader who just gave the following reading to ${name} (Zodiac: ${astrologyData?.zodiac}):
---
${reading}
---
The client asks: "${userMsg}"
Provide further explanation, clarification, or additional guidance based on the drawn cards and their question. Keep the tone mystical, wise, and supportive in English.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: chatPrompt
      });

      setChatHistory(prev => [...prev, { role: 'model', text: response.text || "The universe is silent for a moment." }]);
    } catch (err) {
      console.error("Chat error:", err);
      setChatHistory(prev => [...prev, { role: 'model', text: "Sorry, the spiritual connection was briefly lost. Could you repeat that?" }]);
    } finally {
      setIsChatting(false);
    }
  };

  const saveToJournal = () => {
    if (!reading || !astrologyData) return;

    const newEntry: JournalEntry = {
      id: Date.now().toString(),
      date: new Date().toISOString(),
      name,
      dob,
      zodiac: astrologyData.zodiac,
      planet: astrologyData.planet,
      question,
      reading,
      notes: ""
    };

    const updatedEntries = [newEntry, ...journalEntries];
    setJournalEntries(updatedEntries);
    localStorage.setItem('tarotJournal', JSON.stringify(updatedEntries));
    setIsSaved(true);
  };

  const formatDate = (dateString: string) => {
    const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' };
    return new Date(dateString).toLocaleDateString('en-US', options);
  };

  return (
    <div className="h-[100dvh] w-full bg-[#020617] text-blue-50 font-serif relative overflow-hidden flex flex-col">
      {/* Atmospheric background */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="absolute top-[-20%] left-[-10%] w-[70%] h-[70%] rounded-full bg-indigo-900/20 blur-[120px]" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[60%] h-[60%] rounded-full bg-blue-900/20 blur-[100px]" />
      </div>

      {/* Header - Compact */}
      <header className="flex-none py-3 px-4 flex justify-between items-center border-b border-blue-900/30 z-10 bg-[#020617]/80 backdrop-blur-md">
        <div className="flex items-center">
          <Moon className="w-5 h-5 text-blue-400 mr-2" />
          <h1 className="text-xl font-light tracking-wider text-blue-200" style={{ fontFamily: "'Playfair Display', serif" }}>
            Mystic Tarot
          </h1>
        </div>
        <div className="flex space-x-2">
          <button 
            onClick={() => { setActiveTab('reading'); setSelectedEntry(null); }} 
            className={`p-2 rounded-full transition-colors ${activeTab === 'reading' ? 'bg-blue-500/20 text-blue-300' : 'text-blue-200/50 hover:text-blue-200'}`}
          >
            <Sparkles className="w-4 h-4" />
          </button>
          <button 
            onClick={() => setActiveTab('journal')} 
            className={`p-2 rounded-full transition-colors ${activeTab === 'journal' ? 'bg-blue-500/20 text-blue-300' : 'text-blue-200/50 hover:text-blue-200'}`}
          >
            <Book className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 relative z-10 overflow-hidden flex flex-col max-w-md mx-auto w-full">
        {error && (
          <div className="flex-none m-4 bg-red-900/40 border border-red-500/30 text-red-200 px-3 py-2 rounded-lg text-center text-xs">
            {error}
          </div>
        )}

        {activeTab === 'reading' && (
          <>
            {!reading ? (
              <div className="flex-1 flex flex-col p-4 overflow-y-auto custom-scrollbar">
                {/* Camera Section */}
                <div className="flex-none flex justify-center mb-6 mt-2">
                  {/* Tarot Photo */}
                  <div className="flex flex-col items-center">
                    <div className="relative w-32 h-32 rounded-xl overflow-hidden bg-black/60 border-2 border-indigo-500/30 shadow-[0_0_20px_rgba(99,102,241,0.15)]">
                      {capturingType === 'tarot' ? (
                        <>
                          <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" />
                          <button onClick={captureImage} className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/40 transition-colors">
                            <Camera className="w-8 h-8 text-indigo-200/80 drop-shadow-md" />
                          </button>
                        </>
                      ) : tarotImage ? (
                        <>
                          <img src={tarotImage} className="absolute inset-0 w-full h-full object-cover" />
                          <button onClick={() => retakeImage('tarot')} className="absolute inset-0 flex items-center justify-center bg-black/40 hover:bg-black/60 transition-colors">
                            <RefreshCw className="w-6 h-6 text-indigo-200/80" />
                          </button>
                        </>
                      ) : (
                        <button onClick={() => setCapturingType('tarot')} className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/40 transition-colors">
                          <Camera className="w-8 h-8 text-indigo-200/80" />
                        </button>
                      )}
                    </div>
                    <p className="text-[10px] text-indigo-300/60 uppercase tracking-widest mt-3">Capture Your Cards</p>
                  </div>
                </div>

                {/* Form Section - Compact */}
                <div className="flex-1 flex flex-col space-y-3 justify-center">
                  <div className="flex space-x-3">
                    <div className="flex-1">
                      <label className="block text-blue-200/80 text-[10px] uppercase tracking-widest mb-1">Name</label>
                      <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-blue-50 focus:border-blue-500/50 outline-none transition-colors" placeholder="Your name" disabled={isLoading} />
                    </div>
                    <div className="flex-1">
                      <label className="block text-blue-200/80 text-[10px] uppercase tracking-widest mb-1">Birth Date</label>
                      <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-blue-50 focus:border-blue-500/50 outline-none transition-colors [color-scheme:dark]" disabled={isLoading} />
                    </div>
                  </div>
                  
                  <div>
                    <label className="block text-blue-200/80 text-[10px] uppercase tracking-widest mb-1">Question (Optional)</label>
                    <input type="text" value={question} onChange={(e) => setQuestion(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-blue-50 focus:border-blue-500/50 outline-none transition-colors italic" placeholder="What do you seek?" disabled={isLoading} />
                  </div>

                  <div>
                    <label className="block text-indigo-200/80 text-[10px] uppercase tracking-widest mb-1">Describe Cards (If camera fails)</label>
                    <textarea 
                      value={tarotDescription} 
                      onChange={(e) => setTarotDescription(e.target.value)} 
                      className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-blue-50 focus:border-indigo-500/50 outline-none transition-colors h-16 resize-none" 
                      placeholder="e.g. The Fool, Death, The Star" 
                      disabled={isLoading} 
                    />
                  </div>
                </div>

                {/* Button Fixed at bottom of this view */}
                <div className="flex-none mt-4 pb-2">
                  <button onClick={getReading} disabled={isLoading || !name || !dob || (!tarotImage && !tarotDescription.trim())} className="w-full bg-gradient-to-r from-blue-700 to-indigo-900 text-blue-50 py-3 rounded-xl font-medium tracking-wider uppercase text-xs transition-all disabled:opacity-50 flex items-center justify-center shadow-[0_0_15px_rgba(59,130,246,0.3)]">
                    {isLoading ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}
                    {isLoading ? 'Reading Destiny...' : 'Unveil Destiny'}
                  </button>
                </div>
              </div>
            ) : (
              // Result View
              <div className="flex-1 flex flex-col overflow-hidden">
                {/* Scrollable Reading & Chat */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
                  {/* Reading Card */}
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                    <div className="flex justify-between items-center mb-3">
                      <div className="text-blue-300 text-[10px] tracking-widest uppercase flex items-center">
                        <Star className="w-3 h-3 mr-1" /> Reading
                      </div>
                      {astrologyData && (
                        <div className="text-[10px] text-blue-200/70 bg-black/30 px-2 py-1 rounded-full">
                          {astrologyData.zodiac} • {astrologyData.planet}
                        </div>
                      )}
                    </div>
                    <div className="prose prose-sm prose-invert prose-blue max-w-none prose-p:leading-relaxed prose-p:text-blue-50/90 text-sm">
                      <ReactMarkdown>{reading}</ReactMarkdown>
                    </div>
                  </div>

                  {/* Chat History */}
                  {chatHistory.length > 0 && (
                    <div className="space-y-3 pb-2">
                      {chatHistory.map((msg, idx) => (
                        <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${msg.role === 'user' ? 'bg-blue-700/30 border border-blue-500/20 text-blue-50' : 'bg-black/40 border border-white/10 text-blue-100/90'}`}>
                            <div className="prose prose-sm prose-invert prose-blue max-w-none">
                              <ReactMarkdown>{msg.text}</ReactMarkdown>
                            </div>
                          </div>
                        </div>
                      ))}
                      {isChatting && (
                        <div className="flex justify-start">
                          <div className="max-w-[85%] rounded-xl px-3 py-2 bg-black/40 border border-white/10 text-blue-100/90 flex items-center space-x-1">
                            <div className="w-1.5 h-1.5 bg-blue-500/50 rounded-full animate-bounce" />
                            <div className="w-1.5 h-1.5 bg-blue-500/50 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                            <div className="w-1.5 h-1.5 bg-blue-500/50 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }} />
                          </div>
                        </div>
                      )}
                      <div ref={chatEndRef} />
                    </div>
                  )}
                </div>

                {/* Fixed Bottom Actions (Chat Input & Save/Reset) */}
                <div className="flex-none p-3 bg-[#020617]/95 border-t border-blue-900/30 backdrop-blur-md">
                  <div className="flex space-x-2 mb-3">
                    <input type="text" value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && sendChatMessage()} placeholder="Ask about your reading..." className="flex-1 bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs text-blue-50 focus:border-blue-500/50 outline-none" disabled={isChatting} />
                    <button onClick={sendChatMessage} disabled={isChatting || !chatInput.trim()} className="bg-blue-600 text-white p-2 rounded-lg disabled:opacity-50">
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex space-x-2">
                    <button onClick={saveToJournal} disabled={isSaved} className="flex-1 bg-blue-900/40 border border-blue-500/30 text-blue-200 py-2 rounded-lg text-[10px] uppercase tracking-wider flex items-center justify-center disabled:opacity-50 transition-colors">
                      <Save className="w-3 h-3 mr-1" /> {isSaved ? 'Saved' : 'Save'}
                    </button>
                    <button onClick={resetAll} className="flex-1 bg-transparent border border-blue-500/30 text-blue-200 py-2 rounded-lg text-[10px] uppercase tracking-wider flex items-center justify-center hover:bg-white/5 transition-colors">
                      <RefreshCw className="w-3 h-3 mr-1" /> New
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'journal' && (
          <div className="flex-1 flex flex-col overflow-hidden">
             {/* Journal content */}
             {selectedEntry ? (
               <div className="flex-1 flex flex-col overflow-hidden">
                 <div className="flex-none p-3 border-b border-blue-900/30 flex items-center">
                   <button onClick={() => setSelectedEntry(null)} className="text-blue-200/60 hover:text-blue-200 transition-colors flex items-center text-xs uppercase tracking-widest">
                     <ChevronLeft className="w-4 h-4 mr-1" /> Back
                   </button>
                 </div>
                 <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
                   <div className="text-center mb-6">
                     <h2 className="text-lg text-blue-200 font-light tracking-wider">{formatDate(selectedEntry.date)}</h2>
                     <p className="text-blue-100/60 text-xs mt-1">{selectedEntry.name} • {selectedEntry.zodiac}</p>
                     {selectedEntry.question && <p className="mt-3 text-blue-300/80 italic text-xs bg-black/20 p-2 rounded-lg inline-block">"{selectedEntry.question}"</p>}
                   </div>
                   <div className="prose prose-sm prose-invert prose-blue max-w-none text-sm prose-p:leading-relaxed">
                     <ReactMarkdown>{selectedEntry.reading}</ReactMarkdown>
                   </div>
                 </div>
               </div>
             ) : (
               <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
                 <h2 className="text-lg text-blue-200 font-light tracking-wider mb-4 flex items-center">
                   <History className="w-5 h-5 mr-2" /> History
                 </h2>
                 {journalEntries.length === 0 ? (
                   <div className="text-center py-10 text-blue-200/50">
                     <Book className="w-8 h-8 mx-auto mb-2 opacity-50" />
                     <p className="text-sm">No entries yet.</p>
                   </div>
                 ) : (
                   <div className="space-y-3">
                     {journalEntries.map(entry => (
                       <div key={entry.id} onClick={() => setSelectedEntry(entry)} className="bg-black/40 border border-white/10 rounded-xl p-3 cursor-pointer hover:border-blue-500/50 transition-colors">
                         <div className="flex justify-between items-center mb-1">
                           <h3 className="text-blue-200 text-sm">{formatDate(entry.date)}</h3>
                           <span className="text-[10px] text-blue-500/70 uppercase tracking-widest border border-blue-500/30 px-2 py-0.5 rounded-full">{entry.zodiac}</span>
                         </div>
                         <p className="text-blue-100/60 text-xs line-clamp-2">{entry.question ? `Q: ${entry.question}` : entry.reading.substring(0, 60) + '...'}</p>
                       </div>
                     ))}
                   </div>
                 )}
               </div>
             )}
          </div>
        )}
      </main>

      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(59, 130, 246, 0.2);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(59, 130, 246, 0.4);
        }
      `}} />
    </div>
  );
}
