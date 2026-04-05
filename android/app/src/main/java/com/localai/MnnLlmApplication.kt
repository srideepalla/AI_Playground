package com.localai

import android.content.Context

/**
 * Application context provider shim — delegates to MainApplication.
 * The original MnnLlmChat had a full Application subclass; for LocalAI
 * we only need the static context accessor used by the OpenAI service.
 */
object MnnLlmApplication {
    private var appContext: Context? = null

    fun init(context: Context) {
        appContext = context.applicationContext
    }

    fun getAppContext(): Context =
        appContext ?: throw IllegalStateException("MnnLlmApplication not initialized")
}
