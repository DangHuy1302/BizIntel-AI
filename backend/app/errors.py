class ApiError(Exception):
    def __init__(self, status, code, message, details=None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.details = details or {}


def limit_error():
    return ApiError(413, "IMPORT_LIMIT_EXCEEDED", "The file exceeds an import limit.")


def unsupported_file():
    return ApiError(415, "UNSUPPORTED_FILE_TYPE", "Choose a CSV or XLSX file in the supported format.")
