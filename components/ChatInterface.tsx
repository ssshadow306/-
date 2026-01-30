
import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot } from 'lucide-react';
import { ChatMessage } from '../types';
import { chatWithAI } from '../services/geminiService';

interface ChatInterfaceProps {
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  userContext: {
    name: string;
    cycleDay: number;
    isPeriod: boolean;
  };
}

const ChatInterface: React.FC<ChatInterfaceProps> = ({ messages, setMessages, userContext }) => {
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isTyping]);

  const handleSend = async () => {
    if (!input.trim() || isTyping) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: input,
      timestamp: Date.now()
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    // Get response from Local AI Engine
    const history = messages.map(m => ({ role: m.role, text: m.text }));
    const responseText = await chatWithAI(history, userMsg.text, userContext);

    const aiMsg: ChatMessage = {
      id: (Date.now() + 1).toString(),
      role: 'model',
      text: responseText,
      timestamp: Date.now()
    };

    setMessages(prev => [...prev, aiMsg]);
    setIsTyping(false);
  };

  return (
    <div className="flex flex-col h-full bg-white relative">
      {/* Header */}
      <div className="p-4 bg-gradient-to-r from-pink-400 to-rose-400 text-white flex items-center gap-3 shadow-md z-10 shrink-0">
        <div className="p-2 bg-white/20 rounded-full">
          <Bot size={24} />
        </div>
        <div>
          <h3 className="font-bold text-lg">Luna 智能助理</h3>
          <p className="text-xs opacity-90">24h 隨時待命的健康夥伴</p>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-pink-50/50 pb-4">
        {messages.length === 0 && (
          <div className="text-center text-gray-400 mt-6">
            <div className="bg-white p-6 rounded-3xl shadow-sm inline-block max-w-[90%]">
              <p className="mb-2 font-bold text-gray-700">👋 嗨，{userContext.name}！</p>
              <p className="text-sm text-gray-500 leading-relaxed text-left">
                我是妳的健康助理 Luna。有任何問題都可以問我，例如：
              </p>
              <div className="mt-4 flex flex-col gap-2">
                <button onClick={() => setInput("月經來不能吃什麼？")} className="text-xs bg-rose-50 text-rose-600 py-2 px-3 rounded-lg hover:bg-rose-100 transition text-left">🚫 月經不能吃什麼？</button>
                <button onClick={() => setInput("肚子痛怎麼辦？")} className="text-xs bg-rose-50 text-rose-600 py-2 px-3 rounded-lg hover:bg-rose-100 transition text-left">💊 肚子痛怎麼辦？</button>
                <button onClick={() => setInput("經期可以運動嗎？")} className="text-xs bg-rose-50 text-rose-600 py-2 px-3 rounded-lg hover:bg-rose-100 transition text-left">🏃‍♀️ 經期可以運動嗎？</button>
              </div>
            </div>
          </div>
        )}
        {messages.map(msg => (
          <div 
            key={msg.id} 
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div 
              className={`max-w-[85%] p-3 rounded-2xl text-sm leading-relaxed shadow-sm ${
                msg.role === 'user' 
                  ? 'bg-rose-500 text-white rounded-tr-none' 
                  : 'bg-white text-gray-700 rounded-tl-none border border-gray-100'
              }`}
            >
              {msg.text}
            </div>
          </div>
        ))}
        {isTyping && (
          <div className="flex justify-start">
            <div className="bg-white p-4 rounded-2xl rounded-tl-none shadow-sm flex items-center gap-1.5 h-10">
              <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"></span>
              <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.1s'}}></span>
              <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></span>
            </div>
          </div>
        )}
        <div ref={scrollRef} />
      </div>

      {/* Input Area - Sits naturally at the bottom of the column */}
      <div className="p-3 bg-white border-t border-gray-100 flex gap-2 shrink-0 z-20">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          placeholder="輸入妳的問題..."
          className="flex-1 bg-gray-100 rounded-full px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-pink-300 transition-all"
        />
        <button
          onClick={handleSend}
          disabled={isTyping || !input.trim()}
          className="bg-rose-500 text-white p-3 rounded-full hover:bg-rose-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md active:scale-95 flex items-center justify-center aspect-square h-11 w-11"
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  );
};

export default ChatInterface;
