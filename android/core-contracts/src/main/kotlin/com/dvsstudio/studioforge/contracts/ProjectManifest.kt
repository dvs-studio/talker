package com.dvsstudio.studioforge.contracts

/**
 * One layer entry stored inside a [ProjectManifest].
 *
 * Field names match the saved JSON format directly so Android and future
 * desktop ports exchange projects without schema drift.
 */
data class LayerRef(
    val id: String,
    val name: String,
    val type: LayerType,
    val zIndex: Int,
    val assetPath: String? = null,
    val visible: Boolean = true,
    val opacity: Float = 1f,
) {
    init {
        require(id.isNotBlank()) { "LayerRef.id must not be blank" }
        require(opacity.isFinite() && opacity in 0f..1f) {
            "LayerRef.opacity must be in [0, 1], got $opacity"
        }
    }
}

/**
 * Top-level Studio Forge project manifest saved with every project bundle.
 *
 * Uses hand-written JSON serialization/deserialization (no reflection library)
 * to keep `:core-contracts` dependency-free and deterministic across platforms.
 */
data class ProjectManifest(
    val name: String,
    val fps: Int,
    val width: Int,
    val height: Int,
    val layers: List<LayerRef>,
    val schemaVersion: Int = CURRENT_SCHEMA_VERSION,
) {
    init {
        require(schemaVersion == CURRENT_SCHEMA_VERSION) {
            "Unsupported ProjectManifest schemaVersion: $schemaVersion (expected $CURRENT_SCHEMA_VERSION)"
        }
        require(name.isNotBlank()) { "ProjectManifest.name must not be blank" }
        require(fps > 0) { "ProjectManifest.fps must be > 0, got $fps" }
        require(width > 0) { "ProjectManifest.width must be > 0, got $width" }
        require(height > 0) { "ProjectManifest.height must be > 0, got $height" }
        val ids = HashSet<String>(layers.size)
        for (layer in layers) {
            require(ids.add(layer.id)) { "Duplicate layer id in ProjectManifest: ${layer.id}" }
        }
    }

    /** Serializes this manifest to a deterministic UTF-8 JSON object string. */
    fun toJson(): String {
        val sb = StringBuilder(256 + layers.size * 128)
        sb.append('{')
        sb.append("\"schemaVersion\":").append(schemaVersion).append(',')
        sb.append("\"name\":").append(MiniJson.quote(name)).append(',')
        sb.append("\"fps\":").append(fps).append(',')
        sb.append("\"width\":").append(width).append(',')
        sb.append("\"height\":").append(height).append(',')
        sb.append("\"layers\":[")
        for (i in layers.indices) {
            if (i > 0) sb.append(',')
            val layer = layers[i]
            sb.append('{')
            sb.append("\"id\":").append(MiniJson.quote(layer.id)).append(',')
            sb.append("\"name\":").append(MiniJson.quote(layer.name)).append(',')
            sb.append("\"type\":").append(MiniJson.quote(layer.type.name)).append(',')
            sb.append("\"zIndex\":").append(layer.zIndex).append(',')
            sb.append("\"assetPath\":")
            if (layer.assetPath == null) {
                sb.append("null")
            } else {
                sb.append(MiniJson.quote(layer.assetPath))
            }
            sb.append(',')
            sb.append("\"visible\":").append(layer.visible).append(',')
            sb.append("\"opacity\":").append(formatFloat(layer.opacity))
            sb.append('}')
        }
        sb.append("]}")
        return sb.toString()
    }

    companion object {
        const val CURRENT_SCHEMA_VERSION = 1

        /**
         * Parses a [ProjectManifest] from a JSON object string.
         * Throws [IllegalArgumentException] on malformed JSON, missing fields,
         * wrong value types, unknown [LayerType], or unsupported schema version.
         */
        fun fromJson(json: String): ProjectManifest {
            val root = MiniJson.parseObject(json)
            val schemaVersion = root.requireInt("schemaVersion")
            if (schemaVersion != CURRENT_SCHEMA_VERSION) {
                throw IllegalArgumentException(
                    "Unsupported schemaVersion: $schemaVersion (expected $CURRENT_SCHEMA_VERSION)"
                )
            }
            val name = root.requireString("name")
            val fps = root.requireInt("fps")
            val width = root.requireInt("width")
            val height = root.requireInt("height")
            val rawLayers = root.requireArray("layers")

            val layers = ArrayList<LayerRef>(rawLayers.size)
            for (i in rawLayers.indices) {
                val obj = rawLayers[i] as? Map<*, *>
                    ?: throw IllegalArgumentException("layers[$i] must be a JSON object")
                val id = obj.requireString("id", "layers[$i].id")
                val layerName = obj.requireString("name", "layers[$i].name")
                val typeName = obj.requireString("type", "layers[$i].type")
                val type = LayerType.entries.firstOrNull { it.name == typeName }
                    ?: throw IllegalArgumentException("Unknown LayerType at layers[$i].type: $typeName")
                val zIndex = obj.requireInt("zIndex", "layers[$i].zIndex")
                val assetPath = obj.optionalString("assetPath", "layers[$i].assetPath")
                val visible = obj.optionalBoolean("visible", "layers[$i].visible") ?: true
                val opacity = obj.optionalFloat("opacity", "layers[$i].opacity") ?: 1f
                layers.add(
                    LayerRef(
                        id = id,
                        name = layerName,
                        type = type,
                        zIndex = zIndex,
                        assetPath = assetPath,
                        visible = visible,
                        opacity = opacity,
                    )
                )
            }

            return ProjectManifest(
                name = name,
                fps = fps,
                width = width,
                height = height,
                layers = layers,
                schemaVersion = schemaVersion,
            )
        }

        private fun formatFloat(value: Float): String {
            require(value.isFinite()) { "Cannot serialize non-finite float: $value" }
            return value.toString()
        }
    }
}

private fun Map<*, *>.requireString(key: String, label: String = key): String {
    val value = this[key]
    return value as? String
        ?: throw IllegalArgumentException("Expected string for '$label'")
}

private fun Map<*, *>.optionalString(key: String, label: String = key): String? {
    if (!containsKey(key)) return null
    val value = this[key] ?: return null
    return value as? String
        ?: throw IllegalArgumentException("Expected string or null for '$label'")
}

private fun Map<*, *>.requireInt(key: String, label: String = key): Int {
    val value = this[key]
    if (value !is Number) {
        throw IllegalArgumentException("Expected integer for '$label'")
    }
    val d = value.toDouble()
    if (!d.isFinite() || d % 1.0 != 0.0 || d < Int.MIN_VALUE || d > Int.MAX_VALUE) {
        throw IllegalArgumentException("Expected 32-bit integer for '$label', got $value")
    }
    return d.toInt()
}

private fun Map<*, *>.requireArray(key: String, label: String = key): List<*> {
    val value = this[key]
    return value as? List<*>
        ?: throw IllegalArgumentException("Expected array for '$label'")
}

private fun Map<*, *>.optionalBoolean(key: String, label: String = key): Boolean? {
    if (!containsKey(key)) return null
    val value = this[key] ?: return null
    return value as? Boolean
        ?: throw IllegalArgumentException("Expected boolean for '$label'")
}

private fun Map<*, *>.optionalFloat(key: String, label: String = key): Float? {
    if (!containsKey(key)) return null
    val value = this[key] ?: return null
    if (value !is Number) {
        throw IllegalArgumentException("Expected number for '$label'")
    }
    val f = value.toFloat()
    if (!f.isFinite()) {
        throw IllegalArgumentException("Expected finite number for '$label', got $value")
    }
    return f
}

/** Minimal strict recursive-descent JSON reader/escaper with zero external dependencies. */
internal object MiniJson {

    fun quote(value: String): String {
        val sb = StringBuilder(value.length + 2)
        sb.append('"')
        for (ch in value) {
            when (ch) {
                '"' -> sb.append("\\\"")
                '\\' -> sb.append("\\\\")
                '\b' -> sb.append("\\b")
                '\u000C' -> sb.append("\\f")
                '\n' -> sb.append("\\n")
                '\r' -> sb.append("\\r")
                '\t' -> sb.append("\\t")
                else -> {
                    if (ch.code < 0x20) {
                        sb.append("\\u")
                        sb.append(ch.code.toString(16).padStart(4, '0'))
                    } else {
                        sb.append(ch)
                    }
                }
            }
        }
        sb.append('"')
        return sb.toString()
    }

    fun parseObject(input: String): Map<String, Any?> {
        val parser = Parser(input)
        parser.skipWhitespace()
        val value = parser.readObject()
        parser.skipWhitespace()
        if (!parser.isAtEnd()) {
            throw IllegalArgumentException("Unexpected trailing JSON content at index ${parser.pos}")
        }
        return value
    }

    private class Parser(private val src: String) {
        var pos: Int = 0
            private set

        fun isAtEnd(): Boolean = pos >= src.length

        fun skipWhitespace() {
            while (pos < src.length) {
                when (src[pos]) {
                    ' ', '\t', '\r', '\n' -> pos++
                    else -> return
                }
            }
        }

        private fun expect(expected: Char) {
            if (pos >= src.length || src[pos] != expected) {
                val found = if (pos < src.length) "'${src[pos]}'" else "EOF"
                throw IllegalArgumentException("Expected '$expected' at index $pos, found $found")
            }
            pos++
        }

        private fun readValue(): Any? {
            skipWhitespace()
            if (pos >= src.length) {
                throw IllegalArgumentException("Unexpected EOF while reading JSON value at index $pos")
            }
            return when (val ch = src[pos]) {
                '{' -> readObject()
                '[' -> readArray()
                '"' -> readString()
                't' -> readLiteral("true", true)
                'f' -> readLiteral("false", false)
                'n' -> readLiteral("null", null)
                '-', in '0'..'9' -> readNumber()
                else -> throw IllegalArgumentException("Unexpected character '$ch' at index $pos")
            }
        }

        fun readObject(): Map<String, Any?> {
            expect('{')
            skipWhitespace()
            val map = LinkedHashMap<String, Any?>()
            if (pos < src.length && src[pos] == '}') {
                pos++
                return map
            }
            while (true) {
                skipWhitespace()
                if (pos >= src.length || src[pos] != '"') {
                    throw IllegalArgumentException("Expected object key string at index $pos")
                }
                val key = readString()
                skipWhitespace()
                expect(':')
                val value = readValue()
                map[key] = value
                skipWhitespace()
                if (pos >= src.length) {
                    throw IllegalArgumentException("Unterminated JSON object at index $pos")
                }
                when (src[pos]) {
                    ',' -> pos++
                    '}' -> {
                        pos++
                        return map
                    }
                    else -> throw IllegalArgumentException("Expected ',' or '}' at index $pos, found '${src[pos]}'")
                }
            }
        }

        private fun readArray(): List<Any?> {
            expect('[')
            skipWhitespace()
            val list = ArrayList<Any?>()
            if (pos < src.length && src[pos] == ']') {
                pos++
                return list
            }
            while (true) {
                list.add(readValue())
                skipWhitespace()
                if (pos >= src.length) {
                    throw IllegalArgumentException("Unterminated JSON array at index $pos")
                }
                when (src[pos]) {
                    ',' -> pos++
                    ']' -> {
                        pos++
                        return list
                    }
                    else -> throw IllegalArgumentException("Expected ',' or ']' at index $pos, found '${src[pos]}'")
                }
            }
        }

        private fun readString(): String {
            expect('"')
            val sb = StringBuilder()
            while (pos < src.length) {
                val ch = src[pos++]
                when (ch) {
                    '"' -> return sb.toString()
                    '\\' -> {
                        if (pos >= src.length) {
                            throw IllegalArgumentException("Unterminated escape sequence at index $pos")
                        }
                        when (val esc = src[pos++]) {
                            '"' -> sb.append('"')
                            '\\' -> sb.append('\\')
                            '/' -> sb.append('/')
                            'b' -> sb.append('\b')
                            'f' -> sb.append('\u000C')
                            'n' -> sb.append('\n')
                            'r' -> sb.append('\r')
                            't' -> sb.append('\t')
                            'u' -> {
                                if (pos + 4 > src.length) {
                                    throw IllegalArgumentException("Incomplete unicode escape at index $pos")
                                }
                                val hex = src.substring(pos, pos + 4)
                                val codePoint = hex.toIntOrNull(16)
                                    ?: throw IllegalArgumentException("Invalid unicode escape '\\u$hex' at index $pos")
                                sb.append(codePoint.toChar())
                                pos += 4
                            }
                            else -> throw IllegalArgumentException("Invalid escape '\\$esc' at index ${pos - 1}")
                        }
                    }
                    else -> {
                        if (ch.code < 0x20) {
                            throw IllegalArgumentException("Unescaped control char (0x${ch.code.toString(16)}) in JSON string at index ${pos - 1}")
                        }
                        sb.append(ch)
                    }
                }
            }
            throw IllegalArgumentException("Unterminated JSON string starting before index $pos")
        }

        private fun readLiteral(literal: String, value: Any?): Any? {
            if (!src.startsWith(literal, pos)) {
                throw IllegalArgumentException("Invalid literal at index $pos (expected '$literal')")
            }
            pos += literal.length
            return value
        }

        private fun readNumber(): Number {
            val start = pos
            if (src[pos] == '-') pos++
            if (pos >= src.length) throw IllegalArgumentException("Invalid number at index $start")
            if (src[pos] == '0') {
                pos++
            } else if (src[pos] in '1'..'9') {
                while (pos < src.length && src[pos] in '0'..'9') pos++
            } else {
                throw IllegalArgumentException("Invalid number at index $start")
            }

            var isFloating = false
            if (pos < src.length && src[pos] == '.') {
                isFloating = true
                pos++
                if (pos >= src.length || src[pos] !in '0'..'9') {
                    throw IllegalArgumentException("Invalid fraction in number at index $start")
                }
                while (pos < src.length && src[pos] in '0'..'9') pos++
            }
            if (pos < src.length && (src[pos] == 'e' || src[pos] == 'E')) {
                isFloating = true
                pos++
                if (pos < src.length && (src[pos] == '+' || src[pos] == '-')) pos++
                if (pos >= src.length || src[pos] !in '0'..'9') {
                    throw IllegalArgumentException("Invalid exponent in number at index $start")
                }
                while (pos < src.length && src[pos] in '0'..'9') pos++
            }

            val token = src.substring(start, pos)
            return if (!isFloating) {
                token.toLongOrNull() ?: token.toDoubleOrNull()
                    ?: throw IllegalArgumentException("Invalid integer '$token' at index $start")
            } else {
                token.toDoubleOrNull()
                    ?: throw IllegalArgumentException("Invalid decimal '$token' at index $start")
            }
        }
    }
}
