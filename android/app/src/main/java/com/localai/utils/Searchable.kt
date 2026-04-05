package com.localai.utils

interface Searchable {
    fun onSearchQuery(query: String)
    fun onSearchCleared()
} 