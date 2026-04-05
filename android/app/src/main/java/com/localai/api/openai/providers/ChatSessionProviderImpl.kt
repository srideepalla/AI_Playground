package com.localai.api.openai.providers

import com.localai.llm.LlmSession
import com.localai.api.openai.di.ServiceLocator
import com.localai.api.openai.interfaces.ChatSessionProvider

/**
 * Default ChatSessionProvider implementation.
 * Returns the active LlmSession from LlmRuntimeController (unified session management).
 * Chat and API both use the same session source.
 */
class ChatSessionProviderImpl : ChatSessionProvider {

    override fun getLlmSession(): LlmSession? {
        return try {
            ServiceLocator.getLlmRuntimeController().getActiveSession()
        } catch (e: Exception) {
            null
        }
    }

    override fun hasActiveSession(): Boolean {
        return getLlmSession() != null
    }

    override fun getCurrentSessionId(): String? {
        return try {
            ServiceLocator.getLlmRuntimeController().getActiveSession()?.sessionId
        } catch (e: Exception) {
            null
        }
    }
}
