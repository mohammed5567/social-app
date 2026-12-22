


export class AppError extends Error {
    private readonly statusCode: number = 500
    private readonly details?: unknown
    constructor(msg: string, statusCode: number, details?: unknown) {
        super(msg)
        this.statusCode = statusCode
        this.details = details
    }
}


export class BadRequestException extends AppError {
    constructor(msg: string = "Bad request", details?: unknown) {
        super(msg, 400, details)
    }
}


export class ForbiddenException extends AppError {
    constructor(msg: string = "Forbidden") {
        super(msg, 403)
    }
}


export class ConflictException extends AppError {
    constructor(msg: string = "Conflict") {
        super(msg, 409)
    }
}


export class TooManyRequestsException extends AppError {
    constructor(msg: string = "Too many requests") {
        super(msg, 429)
    }
}


export class NotFoundException extends AppError {
    constructor(msg: string = "not found") {
        super(msg, 404)
    }
}


export class UnAuthorizedException extends AppError {
    constructor(msg: string = "UnAuthorized") {
        super(msg, 401)
    }
}
