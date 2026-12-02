export type WorkspaceSection = 'chat' | 'coding';

export interface MessageAttachment {
  id: string;
  name: string;
  mimeType: string;
  data: string; // base64 without data: prefix
  previewUrl?: string; // local object/data URL for rendering image thumbnails
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  thoughtText?: string;
  attachments?: MessageAttachment[];
  usedThinking?: boolean;
  isStreaming?: boolean;
  error?: string;
  createdAt: number;
}

export interface ConversationSession {
  id: string;
  section: WorkspaceSection;
  title: string;
  codingLanguage?: string;
  messages: ChatMessage[];
  updatedAt: number;
}

export interface ExtractedCodeBlock {
  id: string;
  language: string;
  code: string;
  filename: string;
}
