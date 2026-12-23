import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { CreateResourceDto } from './dto/create-resource.dto';
import { ListResourcesQueryDto } from './dto/list-resources-query.dto';
import { PaginatedResourcesResponseDto, ResourceResponseDto } from './dto/resource-response.dto';
import { UpdateResourceDto } from './dto/update-resource.dto';

@Injectable()
export class ResourcesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateResourceDto): Promise<ResourceResponseDto> {
    try {
      return await this.prisma.resource.create({ data: dto });
    } catch (error: unknown) {
      this.handleWriteError(error);
    }
  }

  async findAll(query: ListResourcesQueryDto): Promise<PaginatedResourcesResponseDto> {
    const { page, limit, q, type, active } = query;
    const skip = (page - 1) * limit;
    if (!Number.isSafeInteger(skip)) {
      throw new BadRequestException('A página ultrapassa o limite permitido.');
    }

    const where: Prisma.ResourceWhereInput = {
      ...(type !== undefined ? { type } : {}),
      ...(active !== undefined ? { active } : {}),
      ...(q !== undefined
        ? {
            OR: [
              { code: { contains: q, mode: 'insensitive' } },
              { name: { contains: q, mode: 'insensitive' } },
              { location: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.resource.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.resource.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string): Promise<ResourceResponseDto> {
    const resource = await this.prisma.resource.findUnique({ where: { id } });
    if (!resource) {
      throw new NotFoundException('Recurso não encontrado.');
    }
    return resource;
  }

  async update(id: string, dto: UpdateResourceDto): Promise<ResourceResponseDto> {
    const data = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    ) as Prisma.ResourceUpdateInput;

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Informe pelo menos um campo para atualizar o recurso.');
    }

    try {
      return await this.prisma.resource.update({ where: { id }, data });
    } catch (error: unknown) {
      this.handleWriteError(error);
    }
  }

  private handleWriteError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        throw new ConflictException('Já existe um recurso com este código.');
      }
      if (error.code === 'P2025') {
        throw new NotFoundException('Recurso não encontrado.');
      }
    }
    throw error;
  }
}
