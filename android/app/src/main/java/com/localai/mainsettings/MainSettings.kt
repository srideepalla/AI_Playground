package com.localai.mainsettings

import android.annotation.SuppressLint
import android.content.Context

@Suppress("DEPRECATION")
object MainSettings {

    @SuppressLint("CommitPrefEdits")
    private fun prefs(context: Context) =
        android.preference.PreferenceManager.getDefaultSharedPreferences(context)

    fun getDefaultTtsModel(context: Context): String? = prefs(context).getString("default_tts_model", null)

    fun setDefaultTtsModel(context: Context, modelId: String) {
        prefs(context).edit().putString("default_tts_model", modelId).apply()
    }

    fun isDefaultTtsModel(context: Context, modelId: String): Boolean =
        getDefaultTtsModel(context) == modelId

    fun getDefaultAsrModel(context: Context): String? = prefs(context).getString("default_asr_model", null)

    fun setDefaultAsrModel(context: Context, modelId: String) {
        prefs(context).edit().putString("default_asr_model", modelId).apply()
    }

    fun isDefaultAsrModel(context: Context, modelId: String): Boolean =
        getDefaultAsrModel(context) == modelId

    fun isApiServiceEnabled(context: Context): Boolean =
        prefs(context).getBoolean("enable_api_service", false)
}
