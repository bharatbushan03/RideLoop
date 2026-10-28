export type AssistantMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  failed?: boolean;
};

export type AssistantInput = {
  message: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  includeRideStatus: boolean;
};

export type AssistantReply = { message: string; createdAt: string };
